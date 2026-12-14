import { createClient, type User as SupabaseUser } from "@supabase/supabase-js";
import { env } from "./env";

/** True when server can verify Supabase Auth access tokens. */
export function isSupabaseAuthConfigured(): boolean {
  return Boolean(env.supabaseUrl && env.supabaseAnonKey);
}

export function createSupabaseAuthClient() {
  if (!isSupabaseAuthConfigured()) {
    throw new Error("Supabase Auth is not configured (SUPABASE_URL / SUPABASE_ANON_KEY)");
  }
  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

/**
 * Verify a Supabase Auth access token and return the Auth user.
 * Returns null when the token is invalid or Auth is not configured.
 */
export async function verifySupabaseAccessToken(
  accessToken: string,
): Promise<SupabaseUser | null> {
  if (!accessToken || !isSupabaseAuthConfigured()) return null;
  try {
    const supabase = createSupabaseAuthClient();
    const { data, error } = await supabase.auth.getUser(accessToken);
    if (error || !data.user) return null;
    return data.user;
  } catch {
    return null;
  }
}

export function normalizeAuthEmail(email: string | undefined | null): string | null {
  if (!email) return null;
  const trimmed = email.trim().toLowerCase();
  return trimmed.includes("@") ? trimmed : null;
}

export function displayNameFromSupabaseUser(user: SupabaseUser): string {
  const meta = user.user_metadata ?? {};
  const fromMeta =
    (typeof meta.full_name === "string" && meta.full_name) ||
    (typeof meta.name === "string" && meta.name) ||
    (typeof meta.preferred_username === "string" && meta.preferred_username);
  if (fromMeta && fromMeta.trim()) return fromMeta.trim().slice(0, 255);
  const email = normalizeAuthEmail(user.email);
  if (email) return email.split("@")[0]!.slice(0, 255);
  return "User";
}
