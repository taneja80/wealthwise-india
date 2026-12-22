import { TRPCError } from "@trpc/server";
import type { TrpcContext } from "../context";

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const store = new Map<string, RateLimitEntry>();

// Clean up expired entries every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of store) {
    if (now >= entry.resetAt) {
      store.delete(key);
    }
  }
}, 5 * 60 * 1000).unref();

/**
 * Check rate limit for a given key.
 * @returns true if the request should be allowed, false if rate limited.
 */
function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = store.get(key);

  if (!entry || now >= entry.resetAt) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }

  entry.count++;
  return entry.count <= maxRequests;
}

/**
 * Client IP for rate limiting when behind a reverse proxy that appends to
 * X-Forwarded-For. Prefer the right-most hop (added by the trusted proxy) so
 * clients cannot rotate keys by spoofing the left-most value.
 *
 * Falls back to X-Real-IP, then "unknown".
 */
export function getClientIp(headers: Headers): string {
  // Prefer platform edge headers that clients cannot spoof.
  const vercelForwarded = headers.get("x-vercel-forwarded-for");
  if (vercelForwarded) {
    const first = vercelForwarded.split(",")[0]?.trim();
    if (first) return first;
  }

  const cfConnecting = headers.get("cf-connecting-ip")?.trim();
  if (cfConnecting) {
    return cfConnecting;
  }

  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded
      .split(",")
      .map((h) => h.trim())
      .filter(Boolean);
    if (hops.length > 0) {
      return hops[hops.length - 1]!;
    }
  }

  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp;
  }

  return "unknown";
}

/**
 * Extracts a rate-limit key from context.
 * Uses user ID if authenticated, otherwise falls back to a header-based identifier.
 */
function getKey(ctx: TrpcContext, prefix: string): string {
  if (ctx.user) {
    return `${prefix}:user:${ctx.user.id}`;
  }
  const ip = getClientIp(ctx.req.headers);
  return `${prefix}:ip:${ip}`;
}

/**
 * Rate limit presets.
 */
export const RateLimits = {
  /** Auth endpoints: 10 attempts per 15 minutes */
  auth: { maxRequests: 10, windowMs: 15 * 60 * 1000 },
  /** Password-reset requests: 5 per 15 minutes (stricter than login) */
  passwordReset: { maxRequests: 5, windowMs: 15 * 60 * 1000 },
  /** Chat/AI endpoints: 30 messages per 5 minutes */
  chat: { maxRequests: 30, windowMs: 5 * 60 * 1000 },
  /** Write endpoints (mutations): 60 per minute */
  mutation: { maxRequests: 60, windowMs: 60 * 1000 },
  /** Keepalive endpoint (when CRON_SECRET is unset): 10 requests per 15 minutes */
  keepalive: { maxRequests: 10, windowMs: 15 * 60 * 1000 },
} as const;

/**
 * Check an IP-based rate limit for non-tRPC routes (e.g. Hono HTTP handlers).
 * @returns true if the request should be allowed, false if rate limited.
 */
export function checkIpRateLimit(
  headers: Headers,
  prefix: string,
  config: { maxRequests: number; windowMs: number },
): boolean {
  const ip = getClientIp(headers);
  return checkRateLimit(`${prefix}:ip:${ip}`, config.maxRequests, config.windowMs);
}

/**
 * Enforce a rate limit. Throws a TRPC TOO_MANY_REQUESTS error if exceeded.
 */
export function enforceRateLimit(
  ctx: TrpcContext,
  prefix: string,
  config: { maxRequests: number; windowMs: number },
) {
  const key = getKey(ctx, prefix);
  if (!checkRateLimit(key, config.maxRequests, config.windowMs)) {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "Too many requests. Please try again later.",
    });
  }
}
