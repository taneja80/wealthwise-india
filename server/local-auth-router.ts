import { randomBytes } from "node:crypto";
import { z } from "zod";
import { createRouter, publicQuery, authedQuery } from "./middleware";
import { ensureDbReady } from "./queries/connection";
import { localUsers, passwordResetTokens } from "@db/schema";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import * as cookie from "cookie";
import { env } from "./lib/env";
import { getSessionCookieOptions } from "./lib/cookies";
import { LocalSession } from "@contracts/constants";
import { enforceRateLimit, RateLimits } from "./lib/rate-limit";
import { strongPassword } from "./lib/validation";
import { sendPasswordResetEmail } from "./lib/email";
import {
  AUTH_MESSAGES,
  DUMMY_PASSWORD_HASH,
  RESET_TOKEN_TTL_MS,
  buildResetUrl,
  computePasswordFingerprint,
  generateResetToken,
  hashResetToken,
  isResetExpired,
} from "./lib/password-reset";
import { isSupabaseAuthConfigured, verifySupabaseAccessToken } from "./lib/supabase-auth";
import { linkOrCreateLocalUserFromSupabase, OAUTH_MESSAGES } from "./lib/oauth-link";

let ephemeralDevSecret: string | undefined;

const getJwtSecret = () => {
  if (env.jwtSecret) {
    return new TextEncoder().encode(env.jwtSecret);
  }
  if (env.isProduction) {
    throw new Error("JWT_SECRET environment variable is required");
  }
  if (!ephemeralDevSecret) {
    ephemeralDevSecret = randomBytes(32).toString("hex");
    console.warn("[auth] JWT_SECRET is not set; using ephemeral per-process secret for dev/test");
  }
  return new TextEncoder().encode(ephemeralDevSecret);
};

function isUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: unknown; cause?: { code?: unknown } };
  return e.code === "23505" || e.cause?.code === "23505";
}

export function isSessionValidForUser(
  payload: { pwd?: string },
  user: { passwordHash: string | null },
): boolean {
  return Boolean(payload.pwd) && payload.pwd === computePasswordFingerprint(user.passwordHash);
}

async function createToken(
  userId: number,
  email: string,
  role: string,
  passwordHash: string | null,
) {
  return new SignJWT({
    userId,
    email,
    role,
    type: "local",
    pwd: computePasswordFingerprint(passwordHash),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(getJwtSecret());
}

export async function verifyLocalToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret(), { clockTolerance: 60 });
    return payload as { userId: number; email: string; role: string; type: string; pwd?: string };
  } catch {
    return null;
  }
}

function setLocalAuthCookie(resHeaders: Headers, reqHeaders: Headers, token: string) {
  const opts = getSessionCookieOptions(reqHeaders);
  resHeaders.append(
    "set-cookie",
    cookie.serialize(LocalSession.cookieName, token, {
      httpOnly: opts.httpOnly,
      path: opts.path,
      sameSite: opts.sameSite?.toLowerCase() as "lax" | "none",
      secure: opts.secure,
      maxAge: LocalSession.maxAgeMs / 1000,
    }),
  );
}

export function clearLocalAuthCookie(resHeaders: Headers, reqHeaders: Headers) {
  const opts = getSessionCookieOptions(reqHeaders);
  resHeaders.append(
    "set-cookie",
    cookie.serialize(LocalSession.cookieName, "", {
      httpOnly: opts.httpOnly,
      path: opts.path,
      sameSite: opts.sameSite?.toLowerCase() as "lax" | "none",
      secure: opts.secure,
      maxAge: 0,
    }),
  );
}

async function issuePasswordResetForUser(userId: number, email: string) {
  const rawToken = generateResetToken();
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

  const db = await ensureDbReady();
  // Invalidate outstanding unused tokens for this user before issuing a new one.
  await db.transaction(async (tx) => {
    await tx
      .update(passwordResetTokens)
      .set({ usedAt: new Date() })
      .where(and(eq(passwordResetTokens.userId, userId), isNull(passwordResetTokens.usedAt)));

    await tx.insert(passwordResetTokens).values({
      userId,
      tokenHash,
      expiresAt,
    });
  });

  const resetUrl = buildResetUrl(env.appUrl, rawToken);
  await sendPasswordResetEmail(email, resetUrl);
}

/** Burn comparable CPU when the email is unknown so reset requests don't leak existence via timing. */
async function burnResetWork() {
  hashResetToken(generateResetToken());
  await bcrypt.hash(generateResetToken(), 10);
}

export const localAuthRouter = createRouter({
  /** Whether Google (Supabase Auth) sign-in is available on this deployment. */
  oauthStatus: publicQuery.query(() => ({
    google: isSupabaseAuthConfigured(),
  })),

  register: publicQuery
    .input(
      z.object({
        email: z.string().email().max(320),
        password: strongPassword,
        name: z.string().min(1).max(255).optional(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      enforceRateLimit(ctx, "auth", RateLimits.auth);

      const db = await ensureDbReady();
      const normalizedEmail = input.email.trim().toLowerCase();
      const existing = await db.query.localUsers.findFirst({
        where: sql`lower(${localUsers.email}) = ${normalizedEmail}`,
      });
      if (existing) {
        // Match the successful-path cost (password hash) without revealing that the email exists.
        await bcrypt.hash(input.password, 12);
        return { success: false as const, error: AUTH_MESSAGES.registerFailed };
      }
      const passwordHash = await bcrypt.hash(input.password, 12);
      let userId: number;
      try {
        const [inserted] = await db
          .insert(localUsers)
          .values({
            email: normalizedEmail,
            passwordHash,
            name: input.name || normalizedEmail.split("@")[0],
          })
          .returning({ id: localUsers.id });
        userId = inserted.id;
      } catch (err) {
        if (isUniqueViolation(err)) {
          return { success: false as const, error: AUTH_MESSAGES.registerFailed };
        }
        throw err;
      }
      const token = await createToken(userId, normalizedEmail, "user", passwordHash);
      setLocalAuthCookie(ctx.resHeaders, ctx.req.headers, token);
      return {
        success: true as const,
        user: { id: userId, email: normalizedEmail, name: input.name || normalizedEmail.split("@")[0] },
      };
    }),

  login: publicQuery
    .input(
      z.object({
        email: z.string().email(),
        password: z.string(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      enforceRateLimit(ctx, "auth", RateLimits.auth);

      const db = await ensureDbReady();
      const normalizedEmail = input.email.trim().toLowerCase();
      const user = await db.query.localUsers.findFirst({
        where: sql`lower(${localUsers.email}) = ${normalizedEmail}`,
      });
      // OAuth-only accounts have null passwordHash — still burn a compare against the dummy hash.
      const hash = user?.passwordHash ?? DUMMY_PASSWORD_HASH;
      const valid = await bcrypt.compare(input.password, hash);
      if (!user || !user.passwordHash || !valid) {
        return { success: false as const, error: AUTH_MESSAGES.loginFailed };
      }
      await db.update(localUsers).set({ lastSignInAt: new Date() }).where(eq(localUsers.id, user.id));
      const token = await createToken(user.id, user.email, user.role, user.passwordHash);
      setLocalAuthCookie(ctx.resHeaders, ctx.req.headers, token);
      return {
        success: true as const,
        user: { id: user.id, email: user.email, name: user.name },
      };
    }),

  /**
   * Finish Google (Supabase Auth) OAuth: verify access token, link/create local_users,
   * issue the same HTTP-only session cookie email/password login uses.
   */
  completeOAuth: publicQuery
    .input(
      z.object({
        accessToken: z.string().min(20).max(16_000),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      enforceRateLimit(ctx, "auth", RateLimits.auth);

      if (!isSupabaseAuthConfigured()) {
        return { success: false as const, error: OAUTH_MESSAGES.notConfigured };
      }

      const authUser = await verifySupabaseAccessToken(input.accessToken);
      if (!authUser) {
        return { success: false as const, error: OAUTH_MESSAGES.invalidToken };
      }

      const db = await ensureDbReady();
      const linked = await linkOrCreateLocalUserFromSupabase(db, authUser);
      if (!linked.ok) {
        return { success: false as const, error: linked.error };
      }

      const token = await createToken(
        linked.user.id,
        linked.user.email,
        linked.user.role,
        linked.user.passwordHash,
      );
      setLocalAuthCookie(ctx.resHeaders, ctx.req.headers, token);
      return {
        success: true as const,
        isNewUser: linked.isNewUser,
        needsProfileSetup: linked.needsProfileSetup,
        user: {
          id: linked.user.id,
          email: linked.user.email,
          name: linked.user.name,
        },
      };
    }),

  me: publicQuery.query(async ({ ctx }) => {
    const cookies = cookie.parse(ctx.req.headers.get("cookie") || "");
    const token = cookies[LocalSession.cookieName];
    if (!token) return null;
    const payload = await verifyLocalToken(token);
    if (!payload) return null;
    const db = await ensureDbReady();
    const user = await db.query.localUsers.findFirst({
      where: eq(localUsers.id, payload.userId),
    });
    if (!user || !isSessionValidForUser(payload, user)) return null;
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      hasPassword: Boolean(user.passwordHash),
      hasGoogleLink: Boolean(user.supabaseUserId),
      avatar: null,
      createdAt: user.createdAt,
      lastSignInAt: user.lastSignInAt,
    };
  }),

  logout: publicQuery.mutation(async ({ ctx }) => {
    clearLocalAuthCookie(ctx.resHeaders, ctx.req.headers);
    return { success: true as const };
  }),

  /**
   * Start password recovery. Always returns the same success payload so callers
   * cannot tell whether the email is registered.
   */
  requestPasswordReset: publicQuery
    .input(z.object({ email: z.string().email().max(320) }))
    .mutation(async ({ input, ctx }) => {
      enforceRateLimit(ctx, "password-reset", RateLimits.passwordReset);

      const db = await ensureDbReady();
      const normalizedEmail = input.email.trim().toLowerCase();
      const user = await db.query.localUsers.findFirst({
        where: sql`lower(${localUsers.email}) = ${normalizedEmail}`,
      });
      if (user) {
        await issuePasswordResetForUser(user.id, user.email);
      } else {
        await burnResetWork();
      }
      return { success: true as const, message: AUTH_MESSAGES.resetRequested };
    }),

  /** Complete password recovery with a one-time token from the email link. */
  confirmPasswordReset: publicQuery
    .input(
      z.object({
        token: z.string().min(20).max(200),
        newPassword: strongPassword,
      }),
    )
    .mutation(async ({ input, ctx }) => {
      enforceRateLimit(ctx, "password-reset-confirm", RateLimits.passwordReset);

      const tokenHash = hashResetToken(input.token);
      const db = await ensureDbReady();
      const existing = await db.query.passwordResetTokens.findFirst({
        where: and(
          eq(passwordResetTokens.tokenHash, tokenHash),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, new Date()),
        ),
      });

      if (!existing || isResetExpired(existing.expiresAt)) {
        return { success: false as const, error: AUTH_MESSAGES.resetInvalid };
      }

      const newHash = await bcrypt.hash(input.newPassword, 12);
      const updated = await db.transaction(async (tx) => {
        const now = new Date();
        // Atomically claim the token inside the transaction so concurrent requests cannot reuse it.
        const [claimed] = await tx
          .update(passwordResetTokens)
          .set({ usedAt: now })
          .where(
            and(
              eq(passwordResetTokens.tokenHash, tokenHash),
              isNull(passwordResetTokens.usedAt),
              gt(passwordResetTokens.expiresAt, now),
            ),
          )
          .returning();

        if (!claimed) {
          return false;
        }

        await tx
          .update(localUsers)
          .set({ passwordHash: newHash })
          .where(eq(localUsers.id, claimed.userId));

        // Invalidate any other outstanding tokens for this user.
        await tx
          .update(passwordResetTokens)
          .set({ usedAt: now })
          .where(and(eq(passwordResetTokens.userId, claimed.userId), isNull(passwordResetTokens.usedAt)));

        return true;
      });

      if (!updated) {
        return { success: false as const, error: AUTH_MESSAGES.resetInvalid };
      }

      // Force re-login with the new password.
      clearLocalAuthCookie(ctx.resHeaders, ctx.req.headers);
      return { success: true as const, message: AUTH_MESSAGES.resetSuccess };
    }),

  /** Change (or set, for OAuth-only users) password while logged in. */
  changePassword: authedQuery
    .input(
      z.object({
        currentPassword: z.string().max(200).optional(),
        newPassword: strongPassword,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      enforceRateLimit(ctx, "auth", RateLimits.auth);

      const db = await ensureDbReady();
      const user = await db.query.localUsers.findFirst({
        where: eq(localUsers.id, ctx.user.id),
      });
      if (!user) {
        return { success: false as const, error: "Account not found." };
      }

      if (user.passwordHash) {
        if (!input.currentPassword) {
          return { success: false as const, error: "Current password is required." };
        }
        const ok = await bcrypt.compare(input.currentPassword, user.passwordHash);
        if (!ok) {
          return { success: false as const, error: "Current password is incorrect." };
        }
        if (input.currentPassword === input.newPassword) {
          return {
            success: false as const,
            error: "New password must be different from your current password.",
          };
        }
      }

      const newHash = await bcrypt.hash(input.newPassword, 12);
      const now = new Date();

      await db.transaction(async (tx) => {
        await tx
          .update(localUsers)
          .set({ passwordHash: newHash, updatedAt: now })
          .where(eq(localUsers.id, user.id));

        await tx
          .update(passwordResetTokens)
          .set({ usedAt: now })
          .where(and(eq(passwordResetTokens.userId, user.id), isNull(passwordResetTokens.usedAt)));
      });

      const token = await createToken(user.id, user.email, user.role, newHash);
      setLocalAuthCookie(ctx.resHeaders, ctx.req.headers, token);

      return {
        success: true as const,
        message: "Password updated. Other active sessions have been signed out.",
      };
    }),
});
