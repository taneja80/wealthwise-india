import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function readPublicSupabaseConfig(): { url: string; anonKey: string } | null {
  const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? "";
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? "";
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

/** True when the Vite build included public Supabase Auth credentials. */
export function isBrowserSupabaseConfigured(): boolean {
  return readPublicSupabaseConfig() !== null;
}

let browserClient: SupabaseClient | null = null;

/**
 * Browser Supabase client for Google OAuth only.
 * `persistSession: true` is required so `@supabase/auth-js` stores the PKCE
 * `code_verifier` in `localStorage` across the full-page Google redirect;
 * `/auth/callback` calls `signOut({ scope: "local" })` immediately after
 * `completeOAuth` establishes the app `local_sid` cookie.
 */
export function getBrowserSupabase(): SupabaseClient | null {
  const cfg = readPublicSupabaseConfig();
  if (!cfg) return null;
  if (!browserClient) {
    browserClient = createClient(cfg.url, cfg.anonKey, {
      auth: {
        flowType: "pkce",
        persistSession: true,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return browserClient;
}

export function oauthCallbackUrl(): string {
  return `${window.location.origin}/auth/callback`;
}
