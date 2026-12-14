# OAuth sign-in — Supabase Auth + Google

**Status:** Implemented (this branch / PR). WealthWise India keeps **email/password** (local JWT session cookies + Resend password reset) and adds **Continue with Google** via **Supabase Auth**. After Google consent, the app still issues the same `local_sid` HTTP-only cookie the rest of tRPC expects.

## Architecture

1. Login calls Supabase JS `signInWithOAuth({ provider: "google" })` with `redirectTo = {origin}/auth/callback`.
2. `/auth/callback` exchanges the PKCE `code` for a Supabase session, then calls `localAuth.completeOAuth` with the access token.
3. The API verifies the token with `supabase.auth.getUser(accessToken)`, **upserts/links** `local_users` (by `supabaseUserId` or same email), and sets `local_sid`.
4. Account linking: the same email → one wallet (password accounts gain a `supabaseUserId` on first Google sign-in). OAuth-only rows have `passwordHash = null`.

## Dashboard setup (required — secrets you create)

### A. Google Cloud Console

1. Create (or reuse) an OAuth 2.0 Client ID of type **Web application**.
2. Authorized redirect URI must be the **Supabase** callback, not the app URL:

   `https://<PROJECT_REF>.supabase.co/auth/v1/callback`

   Example for this project: `https://qnbzkxrmafjemuvzaajk.supabase.co/auth/v1/callback`
3. Copy the Client ID and Client Secret.

### B. Supabase Auth

1. Open [Supabase Dashboard](https://supabase.com/dashboard) → project **wealthwise-india** → **Authentication** → **Providers** → **Google**.
2. Enable Google; paste Client ID + Secret; save.
3. **Authentication** → **URL Configuration**:
   - **Site URL:** production origin (e.g. `https://wealthwise-india.vercel.app`)
   - **Redirect URLs** allow list (add all that apply):
     - `http://localhost:3000/auth/callback`
     - `https://wealthwise-india.vercel.app/auth/callback`
     - Preview origins you use, e.g. `https://wealthwise-india-*.vercel.app/auth/callback` (or each concrete Preview URL if wildcards are not accepted)

### C. Database migration

After deploy (or locally against the target DB):

```bash
DATABASE_URL='postgresql://…:6543/postgres?pgbouncer=true' npm run db:migrate
```

Migration `0004_supabase_oauth_link` makes `passwordHash` nullable and adds unique `supabaseUserId`.

### D. Vercel / local env

Set for **Production and Preview** (and local `.env` as needed):

| Variable | Where | Notes |
|----------|--------|--------|
| `VITE_SUPABASE_URL` | Vercel + local (build-time) | `https://<ref>.supabase.co` — required for the Google button |
| `VITE_SUPABASE_ANON_KEY` | Vercel + local (build-time) | anon / publishable key |
| `SUPABASE_URL` | Vercel + local (runtime) | Same URL; server falls back to `VITE_SUPABASE_URL` if unset |
| `SUPABASE_ANON_KEY` | Vercel + local (runtime) | Same anon key; server falls back to `VITE_SUPABASE_ANON_KEY` |

Redeploy after changing `VITE_*` so the client bundle picks them up. Without these, Login hides the Google button and email/password still works.

## Explicit non-goals

- No GitHub / Apple providers yet (same code path can extend later)
- No migration of sessions to Supabase JWTs for tRPC (cookie bridge only)
- Password-reset email flow unchanged

## Verify

- `npm run check` / `lint` / `test` / `build`
- Manual: with env + Google provider enabled, Login shows **Continue with Google** → consent → lands on `/dashboard` or `/profile-setup`
