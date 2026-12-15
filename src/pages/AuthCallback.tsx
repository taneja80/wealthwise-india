import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { trpc } from "@/providers/trpc";
import { getBrowserSupabase } from "@/lib/supabase";
import { Wallet } from "lucide-react";

/**
 * Supabase Auth redirect target after Google consent.
 * Exchanges the PKCE `code` for a session, then establishes the app `local_sid` cookie.
 */
export default function AuthCallback() {
  const [error, setError] = useState("");
  const completeOAuth = trpc.localAuth.completeOAuth.useMutation();
  const startedRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    async function finish() {
      const supabase = getBrowserSupabase();
      if (!supabase) {
        if (mountedRef.current) setError("Google sign-in is not configured for this build.");
        return;
      }

      const params = new URLSearchParams(window.location.search);
      const code = params.get("code");
      const oauthError = params.get("error_description") || params.get("error");
      if (oauthError) {
        if (mountedRef.current) setError(oauthError);
        return;
      }
      if (!code) {
        if (mountedRef.current) setError("Missing sign-in code. Please try Google sign-in again.");
        return;
      }

      const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
      if (exchangeError || !data.session?.access_token) {
        if (mountedRef.current) {
          setError(exchangeError?.message || "Could not complete Google sign-in.");
        }
        return;
      }

      try {
        const result = await completeOAuth.mutateAsync({
          accessToken: data.session.access_token,
        });
        if (!mountedRef.current) return;
        if (!result.success) {
          setError(result.error ?? "Sign-in failed.");
          return;
        }
        // Drop any residual Supabase client session — app auth is the cookie.
        await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
        window.location.replace(result.needsProfileSetup ? "/profile-setup" : "/dashboard");
      } catch (err) {
        if (mountedRef.current) {
          setError(err instanceof Error ? err.message : "Sign-in failed.");
        }
      }
    }

    void finish();
    // Run once on mount — mutateAsync identity is stable enough for this page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#0f1a2e] via-[#1a2744] to-[#0f1a2e] px-4">
      <div className="w-full max-w-md text-center space-y-4 bg-white/95 rounded-2xl border border-white/10 shadow-2xl p-8">
        <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-[#1a2744] to-[#2a3a5c] flex items-center justify-center mx-auto">
          <Wallet className="w-7 h-7 text-[#d4a843]" />
        </div>
        {error ? (
          <>
            <h1 className="text-lg font-semibold text-[#0f1a2e]">Google sign-in failed</h1>
            <p className="text-sm text-red-600 bg-red-50 rounded-lg p-3">{error}</p>
            <Link to="/login" className="inline-block text-sm text-[#d4a843] hover:underline font-medium">
              Back to Sign In
            </Link>
          </>
        ) : (
          <>
            <h1 className="text-lg font-semibold text-[#0f1a2e]">Finishing Google sign-in…</h1>
            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-[#d4a843] border-t-transparent" />
            <p className="text-sm text-muted-foreground">Creating your WealthWise session</p>
          </>
        )}
      </div>
    </div>
  );
}
