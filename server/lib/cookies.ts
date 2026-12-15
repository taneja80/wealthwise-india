import type { CookieOptions } from "hono/utils/cookie";

function isLocalhost(headers: Headers): boolean {
  const rawHost = (headers.get("host") || "").trim().toLowerCase();
  if (!rawHost) return false;
  if (rawHost === "::1" || rawHost === "[::1]" || rawHost.startsWith("[::1]:")) {
    return true;
  }
  const hostname = rawHost.split(":")[0];
  return hostname === "localhost" || hostname === "127.0.0.1";
}

/**
 * Session cookie options for the same-origin SPA + API.
 *
 * Always use SameSite=Lax so cross-site navigations/requests cannot carry the
 * session cookie (CSRF mitigation). Secure is enabled off localhost.
 */
export function getSessionCookieOptions(headers: Headers): CookieOptions {
  const localhost = isLocalhost(headers);

  return {
    httpOnly: true,
    path: "/",
    sameSite: "Lax",
    secure: !localhost,
  };
}
