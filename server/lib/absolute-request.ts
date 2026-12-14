/**
 * Vercel Build Output / some Node launchers hand Hono a Request whose `url` is
 * path-only (e.g. `/api/trpc/...`). tRPC's `fetchRequestHandler` does
 * `new URL(req.url)`, which throws `TypeError: Invalid URL` on relative URLs.
 * Rebuild an absolute Request when needed so tRPC (and URL parsing) work.
 */
export function resolveRequestOrigin(req: Request, fallback = "http://localhost"): string {
  const xfHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = xfHost || req.headers.get("host")?.trim();
  if (!host) return fallback;
  const proto =
    req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  return `${proto}://${host}`;
}

export function isAbsoluteHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function ensureWebHeaders(headers: Headers): Headers {
  if (headers && typeof headers.has === "function" && typeof headers.get === "function") {
    return headers;
  }
  const out = new Headers();
  const raw = headers as unknown as Record<string, string | string[] | undefined>;
  for (const [key, value] of Object.entries(raw ?? {})) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) out.append(key, item);
    } else {
      out.set(key, value);
    }
  }
  return out;
}

/**
 * Return a Fetch API Request with an absolute http(s) URL and real `Headers`.
 * Idempotent when the input is already well-formed.
 */
export function toAbsoluteFetchRequest(req: Request, fallbackOrigin?: string): Request {
  const headersOk =
    req.headers && typeof req.headers.has === "function" && typeof req.headers.get === "function";
  const urlOk = isAbsoluteHttpUrl(req.url);
  if (urlOk && headersOk) return req;

  const origin = fallbackOrigin ?? resolveRequestOrigin(req);
  const url = urlOk ? req.url : new URL(req.url, origin).toString();
  const headers = ensureWebHeaders(req.headers);
  const init: RequestInit & { duplex?: "half" } = {
    method: req.method,
    headers,
  };
  if (req.method !== "GET" && req.method !== "HEAD") {
    init.body = req.body;
    init.duplex = "half";
  }
  return new Request(url, init);
}
