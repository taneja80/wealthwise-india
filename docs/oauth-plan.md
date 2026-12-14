# OAuth sign-in — deferred plan

**Status:** Not implemented. WealthWise India ships **email/password only** (local JWT session cookies + Resend password reset). This document is the intentional stub so `USER_GUIDE` / product copy do not promise OAuth until a provider decision lands.

## Why it is blocked today

1. **Product choice required** — Google vs GitHub vs Apple vs Supabase Auth social providers changes UX, ToS, and ops.
2. **Auth model mismatch** — App identity lives in `local_users` + custom signed cookies (`server/local-auth-router.ts`). The legacy `users` table is OAuth-shaped but unused. There is no Supabase Auth client, no OAuth callback routes, and no account-linking flow.
3. **No fake UI** — Login must not show “Continue with Google” (or similar) until a real provider callback exists.

## Recommended path (when approved)

Prefer **Supabase Auth** social login (Google first) while keeping the existing app cookie session *or* migrating sessions to Supabase:

| Step | Work |
|------|------|
| 1 | Enable Google (and optional GitHub) in Supabase Auth; set redirect URLs for prod + Preview |
| 2 | Add `/auth/callback` (or Supabase client exchange) that upserts/links `local_users` (or migrates to `auth.users` IDs) |
| 3 | Issue the same session cookie shape the rest of tRPC expects, **or** teach middleware to accept Supabase JWTs |
| 4 | Account linking: same email → one wallet; conflict UI if password + OAuth collide |
| 5 | Update Login UI with real provider buttons; extend `USER_GUIDE` / `HOSTING.md` env vars |

### Alternative (custom OAuth)

Implement Google OIDC against `local_users` without Supabase Auth. Higher maintenance (token refresh, key rotation, Preview URL allowlists) for little gain while already on Supabase Postgres.

## Env / ops (future)

- Supabase: Auth providers + Site URL / redirect allow list
- Optional: `GOOGLE_CLIENT_ID` / secret only if bypassing Supabase Auth
- Preview deploys need matching redirect URIs

## Explicit non-goals (this PR)

- No OAuth buttons on Login
- No partial Google SDK wiring
- No changes to password-reset email flow

---

*Decision needed to proceed: provider choice (recommend Supabase Auth + Google).*
