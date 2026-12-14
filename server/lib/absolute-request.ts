/**
 * Vercel Build Output / some Node launchers hand the handler a Request whose
 * `url` is path-only (e.g. `/api/trpc/...`) and/or whose `headers` is a plain
 * Node IncomingHttpHeaders object (no `.get` / `.has`). tRPC's
 * `fetchRequestHandler` does `new URL(req.url)`, and Hono `bodyLimit` calls
 * `headers.has` — both crash and Vercel returns plain text ("A server error
 * occurred"), which the client then fails to parse as JSON.
 * Rebuild an absolute Fetch Request with real Web Headers when needed.
 */

function isWebHeaders(headers: unknown): headers is Headers {
  return (
    !!headers &&
    typeof (headers as Headers).has === "function" &&
    typeof (headers as Headers).get === "function"
  );
}

function ensureWebHeaders(headers: Headers | Record<string, unknown> | null | undefined): Headers {
  if (isWebHeaders(headers)) return headers;
  const out = new Headers();
  const raw = (headers ?? {}) as Record<string, string | string[] | undefined>;
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) out.append(key, item);
    } else {
      out.set(key, String(value));
    }
  }
  return out;
}

/** Resolve scheme+host from Web Headers (callers must pass normalized Headers). */
export function originFromHeaders(headers: Headers, fallback = "http://localhost"): string {
  const xfHost = headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = xfHost || headers.get("host")?.trim();
  if (!host) return fallback;
  const proto =
    headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Resolve scheme+host from a Request (tolerates Node plain-object headers). */
export function resolveRequestOrigin(req: Request, fallback = "http://localhost"): string {
  return originFromHeaders(ensureWebHeaders(req.headers), fallback);
}

export function isAbsoluteHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Return a Fetch API Request with an absolute http(s) URL and real `Headers`.
 * Idempotent when the input is already well-formed.
 */
export function toAbsoluteFetchRequest(req: Request, fallbackOrigin?: string): Request {
  const headersOk = isWebHeaders(req.headers);
  const urlOk = isAbsoluteHttpUrl(req.url);
  if (urlOk && headersOk) return req;

  // Normalize headers before reading host/proto (plain Node objects have no .get).
  const headers = ensureWebHeaders(req.headers);
  const origin = fallbackOrigin ?? originFromHeaders(headers);
  const url = urlOk ? req.url : new URL(req.url || "/", origin).toString();
  const init: RequestInit & { duplex?: "half" } = {
    method: req.method || "GET",
    headers,
  };
  if (req.method !== "GET" && req.method !== "HEAD") {
    init.body = req.body;
    init.duplex = "half";
  }
  return new Request(url, init);
}
