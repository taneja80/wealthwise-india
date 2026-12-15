import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/** How long a password-reset link remains valid. */
export const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour

/** Opaque messages that must not reveal whether an email is registered. */
export const AUTH_MESSAGES = {
  loginFailed: "Invalid email or password",
  registerFailed: "Unable to create account. Try signing in, or use a different email.",
  resetRequested:
    "If an account exists for that email, we sent password reset instructions.",
  resetInvalid: "This reset link is invalid or has expired. Request a new one.",
  resetSuccess: "Your password has been updated. You can sign in now.",
} as const;

/**
 * bcrypt hash of a fixed dummy string — used only so failed logins still run
 * a password compare and avoid user-existence timing leaks.
 */
export const DUMMY_PASSWORD_HASH =
  "$2b$12$aPvTtA1yR5Tnz7iziPFki.w9XxnJn9j2F55jFUpdGq0Kb0yKbd77m";

/** Generate a high-entropy URL-safe reset token (raw value emailed to the user). */
export function generateResetToken(): string {
  return randomBytes(32).toString("base64url");
}

/** SHA-256 hex hash of a reset token for DB storage. */
export function hashResetToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function resetTokenHashesEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function isResetExpired(expiresAt: Date, now = new Date()): boolean {
  return expiresAt.getTime() <= now.getTime();
}

export function buildResetUrl(appUrl: string, token: string): string {
  const base = appUrl.replace(/\/$/, "");
  return `${base}/reset-password?token=${encodeURIComponent(token)}`;
}

/**
 * Deterministic fingerprint of a user's password hash (or "oauth" when passwordless).
 * Embedded in session JWTs so resetting a password revokes all existing sessions.
 */
export function computePasswordFingerprint(passwordHash: string | null | undefined): string {
  if (!passwordHash) return "oauth";
  return createHash("sha256").update(passwordHash, "utf8").digest("hex").slice(0, 16);
}
