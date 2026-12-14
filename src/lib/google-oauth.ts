import { getBrowserSupabase, isBrowserSupabaseConfigured, oauthCallbackUrl } from "./supabase";

export function canStartGoogleOAuth(): boolean {
  return isBrowserSupabaseConfigured();
}

/**
 * Redirect the browser into Supabase Auth → Google.
 * Returns an error string if the client is misconfigured or Supabase rejects the start.
 */
export async function startGoogleOAuth(): Promise<{ error?: string }> {
  const supabase = getBrowserSupabase();
  if (!supabase) {
    return { error: "Google sign-in is not configured for this build." };
  }

  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: oauthCallbackUrl(),
      queryParams: {
        prompt: "select_account",
      },
    },
  });

  if (error) {
    return { error: error.message || "Could not start Google sign-in." };
  }
  return {};
}
