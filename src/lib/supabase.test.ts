import { afterEach, describe, expect, it, vi } from "vitest";

describe("browser Supabase OAuth client config", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("enables persistSession with PKCE so code_verifier survives OAuth redirect", async () => {
    vi.resetModules();
    vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("VITE_SUPABASE_ANON_KEY", "anon-test-key");

    const createClientMock = vi.fn(() => ({ auth: {} }));
    vi.doMock("@supabase/supabase-js", () => ({
      createClient: createClientMock,
    }));

    const { getBrowserSupabase } = await import("./supabase");
    getBrowserSupabase();

    expect(createClientMock).toHaveBeenCalledWith(
      "https://example.supabase.co",
      "anon-test-key",
      expect.objectContaining({
        auth: expect.objectContaining({
          flowType: "pkce",
          persistSession: true,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        }),
      }),
    );
  });
});
