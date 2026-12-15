import { describe, expect, it } from "vitest";
import {
  AUTH_MESSAGES,
  buildResetUrl,
  computePasswordFingerprint,
  generateResetToken,
  hashResetToken,
  isResetExpired,
  resetTokenHashesEqual,
} from "./password-reset";
import { isSessionValidForUser } from "../local-auth-router";

describe("password-reset helpers", () => {
  it("generates unique high-entropy tokens", () => {
    const a = generateResetToken();
    const b = generateResetToken();
    expect(a).not.toEqual(b);
    expect(a.length).toBeGreaterThanOrEqual(40);
  });

  it("hashes tokens deterministically and compares safely", () => {
    const token = generateResetToken();
    const hash = hashResetToken(token);
    expect(hash).toHaveLength(64);
    expect(hashResetToken(token)).toEqual(hash);
    expect(resetTokenHashesEqual(hash, hash)).toBe(true);
    expect(resetTokenHashesEqual(hash, hashResetToken("other"))).toBe(false);
  });

  it("builds a reset URL with the encoded token", () => {
    expect(buildResetUrl("https://app.example.com/", "abc+1/x")).toBe(
      "https://app.example.com/reset-password?token=abc%2B1%2Fx",
    );
  });

  it("detects expired tokens", () => {
    const past = new Date(Date.now() - 1000);
    const future = new Date(Date.now() + 60_000);
    expect(isResetExpired(past)).toBe(true);
    expect(isResetExpired(future)).toBe(false);
  });

  it("keeps auth messages non-enumerating", () => {
    expect(AUTH_MESSAGES.resetRequested.toLowerCase()).toContain("if an account exists");
    expect(AUTH_MESSAGES.registerFailed.toLowerCase()).not.toContain("already exists");
    expect(AUTH_MESSAGES.loginFailed.toLowerCase()).toContain("invalid email or password");
  });

  it("computes password fingerprints and invalidates sessions after password change", () => {
    const fp1 = computePasswordFingerprint("hash-old");
    const fp2 = computePasswordFingerprint("hash-new");
    expect(fp1).not.toEqual(fp2);
    expect(computePasswordFingerprint(null)).toBe("oauth");

    expect(isSessionValidForUser({ pwd: fp1 }, { passwordHash: "hash-old" })).toBe(true);
    expect(isSessionValidForUser({ pwd: fp1 }, { passwordHash: "hash-new" })).toBe(false);
    expect(isSessionValidForUser({}, { passwordHash: "hash-old" })).toBe(false);
  });
});
