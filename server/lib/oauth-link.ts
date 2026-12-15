import type { User as SupabaseUser } from "@supabase/supabase-js";
import { eq, sql } from "drizzle-orm";
import { localUsers, userProfiles, type LocalUser } from "@db/schema";
import type { ensureDbReady } from "../queries/connection";
import { displayNameFromSupabaseUser, normalizeAuthEmail } from "./supabase-auth";

type Db = Awaited<ReturnType<typeof ensureDbReady>>;

function isUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: unknown; cause?: { code?: unknown } };
  return e.code === "23505" || e.cause?.code === "23505";
}

export const OAUTH_MESSAGES = {
  notConfigured: "Google sign-in is not configured on this server.",
  invalidToken: "Google sign-in failed. Please try again.",
  emailRequired: "Your Google account did not share an email address. Allow email access and try again.",
  conflict:
    "This Google account is already linked to a different WealthWise user. Sign in with that account, or contact support.",
} as const;

export type OAuthLinkResult =
  | {
      ok: true;
      user: LocalUser;
      isNewUser: boolean;
      needsProfileSetup: boolean;
    }
  | { ok: false; error: string };

/**
 * Upsert / link a `local_users` row from a verified Supabase Auth user.
 * Same email → one wallet (links `supabaseUserId` onto the existing password account).
 */
export async function linkOrCreateLocalUserFromSupabase(
  db: Db,
  authUser: SupabaseUser,
): Promise<OAuthLinkResult> {
  const supabaseUserId = authUser.id;
  const email = normalizeAuthEmail(authUser.email);
  if (!email) {
    return { ok: false, error: OAUTH_MESSAGES.emailRequired };
  }

  const name = displayNameFromSupabaseUser(authUser);

  const bySupabase = await db.query.localUsers.findFirst({
    where: eq(localUsers.supabaseUserId, supabaseUserId),
  });

  if (bySupabase) {
    // Email changed at Google — keep the local email unique; update name / last sign-in.
    if (bySupabase.email.toLowerCase() !== email) {
      const emailTaken = await db.query.localUsers.findFirst({
        where: sql`lower(${localUsers.email}) = ${email}`,
      });
      if (emailTaken && emailTaken.id !== bySupabase.id) {
        return { ok: false, error: OAUTH_MESSAGES.conflict };
      }
      await db
        .update(localUsers)
        .set({ email, name: name || bySupabase.name, lastSignInAt: new Date() })
        .where(eq(localUsers.id, bySupabase.id));
    } else {
      await db
        .update(localUsers)
        .set({ name: name || bySupabase.name, lastSignInAt: new Date() })
        .where(eq(localUsers.id, bySupabase.id));
    }
    const refreshed = await db.query.localUsers.findFirst({
      where: eq(localUsers.id, bySupabase.id),
    });
    if (!refreshed) return { ok: false, error: OAUTH_MESSAGES.invalidToken };
    const profile = await db.query.userProfiles.findFirst({
      where: eq(userProfiles.userId, refreshed.id),
    });
    return {
      ok: true,
      user: refreshed,
      isNewUser: false,
      needsProfileSetup: !profile,
    };
  }

  const byEmail = await db.query.localUsers.findFirst({
    where: sql`lower(${localUsers.email}) = ${email}`,
  });

  if (byEmail) {
    if (byEmail.supabaseUserId && byEmail.supabaseUserId !== supabaseUserId) {
      return { ok: false, error: OAUTH_MESSAGES.conflict };
    }
    await db
      .update(localUsers)
      .set({
        supabaseUserId,
        email, // normalize casing once linked
        name: name || byEmail.name,
        lastSignInAt: new Date(),
      })
      .where(eq(localUsers.id, byEmail.id));
    const refreshed = await db.query.localUsers.findFirst({
      where: eq(localUsers.id, byEmail.id),
    });
    if (!refreshed) return { ok: false, error: OAUTH_MESSAGES.invalidToken };
    const profile = await db.query.userProfiles.findFirst({
      where: eq(userProfiles.userId, refreshed.id),
    });
    return {
      ok: true,
      user: refreshed,
      isNewUser: false,
      needsProfileSetup: !profile,
    };
  }

  try {
    const [inserted] = await db
      .insert(localUsers)
      .values({
        email,
        passwordHash: null,
        supabaseUserId,
        name,
      })
      .returning();

    return {
      ok: true,
      user: inserted,
      isNewUser: true,
      needsProfileSetup: true,
    };
  } catch (err) {
    if (!isUniqueViolation(err)) {
      throw err;
    }

    // Concurrent OAuth or email/password registration won the race — recover cleanly.
    const racedBySupabase = await db.query.localUsers.findFirst({
      where: eq(localUsers.supabaseUserId, supabaseUserId),
    });
    if (racedBySupabase) {
      const profile = await db.query.userProfiles.findFirst({
        where: eq(userProfiles.userId, racedBySupabase.id),
      });
      return {
        ok: true,
        user: racedBySupabase,
        isNewUser: false,
        needsProfileSetup: !profile,
      };
    }

    const racedByEmail = await db.query.localUsers.findFirst({
      where: sql`lower(${localUsers.email}) = ${email}`,
    });
    if (racedByEmail) {
      if (racedByEmail.supabaseUserId && racedByEmail.supabaseUserId !== supabaseUserId) {
        return { ok: false, error: OAUTH_MESSAGES.conflict };
      }
      if (!racedByEmail.supabaseUserId) {
        await db
          .update(localUsers)
          .set({ supabaseUserId, lastSignInAt: new Date() })
          .where(eq(localUsers.id, racedByEmail.id));
      }
      const profile = await db.query.userProfiles.findFirst({
        where: eq(userProfiles.userId, racedByEmail.id),
      });
      return {
        ok: true,
        user: { ...racedByEmail, supabaseUserId },
        isNewUser: false,
        needsProfileSetup: !profile,
      };
    }

    return { ok: false, error: OAUTH_MESSAGES.conflict };
  }
}
