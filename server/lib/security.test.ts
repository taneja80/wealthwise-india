import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { sanitizeCsvCell, toCsvRow } from "../export-router";
import app from "../boot";

describe("CSV injection sanitization", () => {
  it("prefixes non-numeric formula strings with a single quote", () => {
    expect(sanitizeCsvCell("=CMD|'/C calc'!A0")).toBe("'=CMD|'/C calc'!A0");
    expect(sanitizeCsvCell("+1+1")).toBe("'+1+1");
    expect(sanitizeCsvCell("-SUM(A1:A2)")).toBe("'-SUM(A1:A2)");
    expect(sanitizeCsvCell("@SUM(1,2)")).toBe('"\'@SUM(1,2)"');
    expect(sanitizeCsvCell("  =1+1")).toBe("'  =1+1");
    expect(sanitizeCsvCell("\t=1+1")).toBe("'\t=1+1");
    expect(sanitizeCsvCell("\r=1+1")).toBe('"\'\r=1+1"');
  });

  it("preserves numeric negative values and numeric strings without prefixing", () => {
    expect(sanitizeCsvCell(-500)).toBe("-500");
    expect(sanitizeCsvCell("-50000.25")).toBe("-50000.25");
    expect(sanitizeCsvCell("+12.5")).toBe("+12.5");
    expect(sanitizeCsvCell(null)).toBe("");
    expect(sanitizeCsvCell(undefined)).toBe("");
  });

  it("escapes commas, quotes, and newlines properly", () => {
    expect(toCsvRow(["Goal, A", 'Quote "test"', "=HYPERLINK(\"http://evil\")"])).toBe(
      '"Goal, A","Quote ""test""","\'=HYPERLINK(""http://evil"")"',
    );
  });
});

describe("security headers on Hono app", () => {
  it("sets standard security response headers on API responses", async () => {
    const res = await app.request("/api/ping");
    expect(res.status).toBe(200);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect(res.headers.get("permissions-policy")).toBe(
      "camera=(), microphone=(), geolocation=()",
    );
  });
});

describe("transactional email hardening", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("JWT_SECRET", "test");
    vi.stubEnv("DATABASE_URL", "postgresql://local/test");
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("returns network_error instead of throwing when fetch rejects", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("connect ECONNREFUSED")));
    const { sendTransactionalEmail } = await import("./email");

    const res = await sendTransactionalEmail({
      to: "user@example.com",
      subject: "Test",
      text: "Hello",
    });

    expect(res).toEqual({ ok: false, mode: "none", reason: "network_error" });
  });

  it("HTML-escapes resetUrl in password reset email", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    const { sendPasswordResetEmail } = await import("./email");

    await sendPasswordResetEmail("user@example.com", 'https://example.com/reset?a="1"&b=<x>');

    const [, init] = fetchMock.mock.calls[0] as [string, { body: string }];
    const parsed = JSON.parse(init.body) as { html: string };
    expect(parsed.html).toContain(
      'href="https://example.com/reset?a=&quot;1&quot;&amp;b=&lt;x&gt;"',
    );
  });
});
