import { describe, expect, it } from "vitest";
import { displayNameFromSupabaseUser, normalizeAuthEmail } from "./supabase-auth";
import type { User as SupabaseUser } from "@supabase/supabase-js";

function fakeUser(partial: Partial<SupabaseUser> & { email?: string | null }): SupabaseUser {
  return {
    id: "user-1",
    app_metadata: {},
    user_metadata: {},
    aud: "authenticated",
    created_at: new Date().toISOString(),
    ...partial,
  } as SupabaseUser;
}

describe("normalizeAuthEmail", () => {
  it("lowercases and trims", () => {
    expect(normalizeAuthEmail("  Foo@Example.COM ")).toBe("foo@example.com");
  });

  it("rejects missing or invalid values", () => {
    expect(normalizeAuthEmail(null)).toBeNull();
    expect(normalizeAuthEmail("")).toBeNull();
    expect(normalizeAuthEmail("not-an-email")).toBeNull();
  });
});

describe("displayNameFromSupabaseUser", () => {
  it("prefers full_name metadata", () => {
    expect(
      displayNameFromSupabaseUser(
        fakeUser({ email: "a@b.com", user_metadata: { full_name: "Ada Lovelace" } }),
      ),
    ).toBe("Ada Lovelace");
  });

  it("falls back to email local-part", () => {
    expect(displayNameFromSupabaseUser(fakeUser({ email: "ada@example.com", user_metadata: {} }))).toBe(
      "ada",
    );
  });
});
