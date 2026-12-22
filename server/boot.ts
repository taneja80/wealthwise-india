import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { HttpBindings } from "@hono/node-server";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { appRouter } from "./router";
import { createContext } from "./context";
import { toAbsoluteFetchRequest } from "./lib/absolute-request";
import { runKeepalive, verifyCronSecret } from "./lib/keepalive";
import { checkIpRateLimit, RateLimits } from "./lib/rate-limit";

const app = new Hono<{ Bindings: HttpBindings }>();

app.use("*", async (c, next) => {
  await next();
  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Frame-Options", "DENY");
  c.header("Referrer-Policy", "strict-origin-when-cross-origin");
  c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
});

app.use(bodyLimit({ maxSize: 50 * 1024 * 1024 }));

// Health check endpoint (non-tRPC, for load balancers / uptime monitors)
app.get("/api/ping", (c) => c.json({ ok: true, ts: Date.now() }));
app.get("/api/keepalive", async (c) => {
  c.header("Cache-Control", "no-store");
  const cronSecret = (process.env.CRON_SECRET ?? "").trim();
  if (!verifyCronSecret(c.req.header("authorization"), cronSecret)) {
    return c.json({ ok: false, error: "Unauthorized" }, 401);
  }
  if (!cronSecret && !checkIpRateLimit(c.req.raw.headers, "keepalive", RateLimits.keepalive)) {
    return c.json({ ok: false, error: "Too many requests" }, 429);
  }
  const result = await runKeepalive();
  return c.json(result, result.ok ? 200 : 503);
});
app.use("/api/trpc/*", async (c) => {
  // Vercel may pass a path-only Request URL; tRPC requires an absolute URL.
  const req = toAbsoluteFetchRequest(c.req.raw);
  return fetchRequestHandler({
    endpoint: "/api/trpc",
    req,
    router: appRouter,
    createContext,
  });
});
app.all("/api/*", (c) => c.json({ error: "Not Found" }, 404));

export default app;
