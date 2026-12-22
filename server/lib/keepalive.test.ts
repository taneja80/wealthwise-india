import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { ensureDbReadyMock } = vi.hoisted(() => ({
  ensureDbReadyMock: vi.fn(),
}));

vi.mock("../queries/connection", () => ({
  ensureDbReady: ensureDbReadyMock,
}));

import app from "../boot";

function makeMockDb(limitImpl: () => Promise<unknown>) {
  return {
    select: () => ({
      from: () => ({
        limit: limitImpl,
      }),
    }),
  };
}

let ipCounter = 0;
function uniqueIp() {
  ipCounter += 1;
  return `198.51.100.${ipCounter}`;
}

describe("GET /api/keepalive", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("JWT_SECRET", "test");
    vi.stubEnv("DATABASE_URL", "postgresql://local/test");
    vi.stubEnv("CRON_SECRET", "");
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("VITE_SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_ANON_KEY", "");
    vi.stubEnv("VITE_SUPABASE_ANON_KEY", "");
    ensureDbReadyMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("returns 200 with no-store when DB succeeds and Supabase Auth is unconfigured", async () => {
    ensureDbReadyMock.mockResolvedValue(makeMockDb(async () => [{ id: 1 }]));

    const res = await app.request("/api/keepalive", {
      headers: { "x-vercel-forwarded-for": uniqueIp() },
    });

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = (await res.json()) as {
      ok: boolean;
      db: string;
      supabaseAuth: string;
      ts: number;
    };
    expect(body.ok).toBe(true);
    expect(body.db).toBe("ok");
    expect(body.supabaseAuth).toBe("unconfigured");
    expect(typeof body.ts).toBe("number");
  });

  it("checks Supabase Auth health endpoint when configured", async () => {
    ensureDbReadyMock.mockResolvedValue(makeMockDb(async () => []));
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co/");
    vi.stubEnv("SUPABASE_ANON_KEY", "anon-test-key");
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal("fetch", fetchMock);

    const res = await app.request("/api/keepalive", {
      headers: { "x-vercel-forwarded-for": uniqueIp() },
    });

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://example.supabase.co/auth/v1/health");
    expect(init.method).toBe("GET");
    expect((init.headers as Record<string, string>).apikey).toBe("anon-test-key");
    const body = (await res.json()) as { ok: boolean; db: string; supabaseAuth: string };
    expect(body).toMatchObject({ ok: true, db: "ok", supabaseAuth: "ok" });
  });

  it("returns 503 when Supabase Auth health check fails", async () => {
    ensureDbReadyMock.mockResolvedValue(makeMockDb(async () => []));
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_ANON_KEY", "anon-test-key");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("ENOTFOUND")));
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    const res = await app.request("/api/keepalive", {
      headers: { "x-vercel-forwarded-for": uniqueIp() },
    });

    expect(res.status).toBe(503);
    const body = (await res.json()) as { ok: boolean; db: string; supabaseAuth: string };
    expect(body).toMatchObject({ ok: false, db: "ok", supabaseAuth: "error" });
    expect(warnSpy).toHaveBeenCalled();
  });

  it("returns 503 when Supabase Auth health check returns non-OK status", async () => {
    ensureDbReadyMock.mockResolvedValue(makeMockDb(async () => []));
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_ANON_KEY", "anon-test-key");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 540 }));
    vi.spyOn(console, "warn").mockImplementation(() => undefined);

    const res = await app.request("/api/keepalive", {
      headers: { "x-vercel-forwarded-for": uniqueIp() },
    });

    expect(res.status).toBe(503);
    const body = (await res.json()) as { ok: boolean; db: string; supabaseAuth: string };
    expect(body).toMatchObject({ ok: false, db: "ok", supabaseAuth: "error" });
  });

  it("returns 503 without leaking raw DB errors when database fails", async () => {
    const rawError = "(ENOTFOUND) tenant/user postgres.secretref not found";
    ensureDbReadyMock.mockRejectedValue(new Error(rawError));
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const res = await app.request("/api/keepalive", {
      headers: { "x-vercel-forwarded-for": uniqueIp() },
    });

    expect(res.status).toBe(503);
    const text = await res.text();
    expect(text).not.toContain("secretref");
    expect(text).not.toContain("ENOTFOUND");
    const body = JSON.parse(text) as { ok: boolean; db: string };
    expect(body).toMatchObject({ ok: false, db: "error" });
    expect(errSpy).toHaveBeenCalled();
  });

  it("enforces CRON_SECRET when configured", async () => {
    ensureDbReadyMock.mockResolvedValue(makeMockDb(async () => []));
    vi.stubEnv("CRON_SECRET", "super-secret-cron-token");

    const missing = await app.request("/api/keepalive", {
      headers: { "x-vercel-forwarded-for": uniqueIp() },
    });
    expect(missing.status).toBe(401);

    const wrong = await app.request("/api/keepalive", {
      headers: {
        authorization: "Bearer wrong-token",
        "x-vercel-forwarded-for": uniqueIp(),
      },
    });
    expect(wrong.status).toBe(401);

    const valid = await app.request("/api/keepalive", {
      headers: {
        authorization: "Bearer super-secret-cron-token",
        "x-vercel-forwarded-for": uniqueIp(),
      },
    });
    expect(valid.status).toBe(200);
  });

  it("rate limits unauthenticated requests from the same IP when CRON_SECRET is unset", async () => {
    ensureDbReadyMock.mockResolvedValue(makeMockDb(async () => []));
    const ip = uniqueIp();

    for (let i = 0; i < 10; i++) {
      const res = await app.request("/api/keepalive", {
        headers: { "x-vercel-forwarded-for": ip },
      });
      expect(res.status).toBe(200);
    }

    const limited = await app.request("/api/keepalive", {
      headers: { "x-vercel-forwarded-for": ip },
    });
    expect(limited.status).toBe(429);
  });
});
