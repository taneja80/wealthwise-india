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
 * Sessions are not persisted here — the app issues its own `local_sid` cookie after `/auth/callback`.
 */
export function getBrowserSupabase(): SupabaseClient | null {
  const cfg = readPublicSupabaseConfig();
  if (!cfg) return null;
  if (!browserClient) {
    browserClient = createClient(cfg.url, cfg.anonKey, {
      auth: {
        flowType: "pkce",
        persistSession: false,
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
