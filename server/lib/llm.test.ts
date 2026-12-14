import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

describe("llm provider resolution", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("prefers AI Gateway when AI_GATEWAY_API_KEY is set", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("JWT_SECRET", "test");
    vi.stubEnv("DATABASE_URL", "postgresql://local/test");
    vi.stubEnv("AI_GATEWAY_API_KEY", "gateway-key");
    vi.stubEnv("GEMINI_API_KEY", "gemini-key");

    const { resolveLlmProvider } = await import("./llm");
    expect(resolveLlmProvider()).toBe("ai-gateway");
  });

  it("uses Gemini when only GEMINI_API_KEY is set", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("JWT_SECRET", "test");
    vi.stubEnv("DATABASE_URL", "postgresql://local/test");
    vi.stubEnv("GEMINI_API_KEY", "gemini-key");

    const { resolveLlmProvider } = await import("./llm");
    expect(resolveLlmProvider()).toBe("gemini");
  });

  it("uses AI Gateway on Vercel when no Gemini key is present", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("JWT_SECRET", "test");
    vi.stubEnv("DATABASE_URL", "postgresql://local/test");
    vi.stubEnv("VERCEL", "1");

    const { resolveLlmProvider } = await import("./llm");
    expect(resolveLlmProvider()).toBe("ai-gateway");
  });

  it("returns none when no provider credentials are configured", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("JWT_SECRET", "test");
    vi.stubEnv("DATABASE_URL", "postgresql://local/test");

    const { resolveLlmProvider } = await import("./llm");
    expect(resolveLlmProvider()).toBe("none");
  });
});
