import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

describe("llm provider resolution", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("JWT_SECRET", "test");
    vi.stubEnv("DATABASE_URL", "postgresql://local/test");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("AI_GATEWAY_API_KEY", "");
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("VERCEL_OIDC_TOKEN", "");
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

  it("reads refreshed VERCEL_OIDC_TOKEN and options.oidcToken dynamically at call time", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("JWT_SECRET", "test");
    vi.stubEnv("DATABASE_URL", "postgresql://local/test");
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_OIDC_TOKEN", "initial-stale-token");

    const { generateChatCompletion } = await import("./llm");

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: "ok" } }] }),
    });
    vi.stubGlobal("fetch", fetchMock);

    vi.stubEnv("VERCEL_OIDC_TOKEN", "refreshed-env-token");
    await generateChatCompletion([{ role: "user", content: "hi" }]);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "https://ai-gateway.vercel.sh/v1/chat/completions",
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer refreshed-env-token" }),
      }),
    );

    await generateChatCompletion([{ role: "user", content: "hi" }], {
      oidcToken: "request-header-token",
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "https://ai-gateway.vercel.sh/v1/chat/completions",
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer request-header-token" }),
      }),
    );
  });
});
