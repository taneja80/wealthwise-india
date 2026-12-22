# Hosting WealthWise India

The app is a Vite React SPA + Hono/tRPC API + Postgres. **Production target is Vercel + Supabase + Gemini 3.8 Flash.**

## Production — Vercel + Supabase (recommended)

### 1. Database (Supabase)

1. Create a Supabase project (or use the existing `wealthwise-india` project).
2. Apply **versioned** Drizzle migrations (never boot-time `push --force`):

   ```bash
   DATABASE_URL='postgresql://…:6543/postgres?pgbouncer=true' npm run db:migrate
   ```

   Migrations live in `db/migrations/`. Generate new ones with `npm run db:generate` after schema edits. Prefer migrate over `db:push` for any shared database.
3. Copy the **Transaction pooler** connection string (port **6543**) from  
   Supabase → Project Settings → Database → Connection string.
4. Prefer appending `?pgbouncer=true` if it is not already present.

### 2. AI (Gemini 3.8 Flash)

Pick one:

| Mode | Env | Notes |
|------|-----|--------|
| Direct Google API | `GEMINI_API_KEY` + optional `GEMINI_MODEL=gemini-3.8-flash` | Get a key from [Google AI Studio](https://aistudio.google.com/apikey) |
| Vercel AI Gateway | OIDC on Vercel (automatic) or `AI_GATEWAY_API_KEY` | Model default `google/gemini-3.8-flash` |

On Vercel, AI Gateway is preferred when no Gemini key is set (uses `VERCEL_OIDC_TOKEN`).

### 3. Vercel project

1. Import the GitHub repo `taneja80/wealthwise-india` into Vercel (team of your choice).
2. Framework preset: leave as configured by `vercel.json` (custom Build Output API via `scripts/vercel-build.mjs`).
3. Set environment variables for **Production and Preview** (see parity notes below).
4. Deploy. The app serves the SPA from CDN and `/api/*` from one Node serverless function (`maxDuration` 60s).

### Environment variables (Production + Preview)

| Variable | Required | Source |
|----------|----------|--------|
| `DATABASE_URL` | yes | Supabase pooler URI |
| `JWT_SECRET` | yes | Long random string |
| `APP_URL` | recommended | Public site origin for password-reset / OAuth redirects (else `https://$VERCEL_URL`) |
| `RESEND_API_KEY` | yes for password reset email | [Resend](https://resend.com/api-keys) |
| `RESEND_FROM_EMAIL` | no | default `WealthWise India <onboarding@resend.dev>` |
| `VITE_SUPABASE_URL` | yes for Google sign-in | Supabase project URL (`https://<ref>.supabase.co`) |
| `VITE_SUPABASE_ANON_KEY` | yes for Google sign-in | Supabase anon / publishable key (browser-safe) |
| `SUPABASE_URL` | recommended for Google | Same as `VITE_SUPABASE_URL` (server falls back to Vite name) |
| `SUPABASE_ANON_KEY` | recommended for Google | Same as `VITE_SUPABASE_ANON_KEY` (server falls back to Vite name) |
| `GEMINI_API_KEY` | recommended* | Google AI Studio |
| `GEMINI_MODEL` | no | default `gemini-3.8-flash` |
| `AI_GATEWAY_API_KEY` | no | if using Gateway locally / without OIDC |
| `AI_GATEWAY_MODEL` | no | default `google/gemini-3.8-flash` |
| `CRON_SECRET` | no | Optional secret to protect `GET /api/keepalive` (Vercel Cron sends it as `Authorization: Bearer <CRON_SECRET>`) |

\*Or rely on AI Gateway OIDC when deployed on Vercel.

**Auth:** email/password + session cookies + Resend reset, plus **Google via Supabase Auth** (bridged to the same `local_sid` cookie). Enable the Google provider, redirect URLs, and env vars per [`docs/oauth-plan.md`](./docs/oauth-plan.md). Redeploy after setting `VITE_*` so the client bundle includes them.

**Do not commit secrets.** Set values in the Vercel dashboard (or `vercel env add`). This repo never invents or stores Production/Preview secret values.

### Preview environment parity

PR Deploy Previews need the same runtime vars as Production or auth/DB/AI will fail silently:

1. In Vercel → Project → Settings → Environment Variables, enable at least:
   - `DATABASE_URL` for **Preview** (dedicated Supabase branch/DB recommended; sharing Production is possible but risky)
   - `JWT_SECRET` for **Preview**
   - `GEMINI_API_KEY` for **Preview** (or ensure AI Gateway OIDC works on Preview)
   - `RESEND_API_KEY` if you want forgot-password emails from Preview URLs
   - `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` (and preferably `SUPABASE_*`) if you want Google sign-in on Preview — also add that Preview origin’s `/auth/callback` to Supabase redirect allow list
2. After schema migrations land on `main`, run `npm run db:migrate` against the **Preview** `DATABASE_URL` as well if Preview uses a separate database.
3. Migrations are **not** run during `vercel-build` or serverless cold start — apply them deliberately (local machine or a one-off job) with the target `DATABASE_URL`.

### Schema deploys (safe path)

| Do | Don't |
|----|-------|
| `npm run db:generate` → review SQL → commit under `db/migrations/` | `drizzle-kit push --force` on Production/Preview |
| `npm run db:migrate` against the target `DATABASE_URL` | Schema push at app boot / Render-style startCommand |
| Keep Production and Preview DBs migrated in lockstep with code | Rely on auto-push from the serverless function |

## Local development

```bash
npm install
npm run dev        # embedded Postgres + migrations + Vite (:3000)
npm run db:seed    # optional demo user (see below)
```

Optional `.env` (copy from `.env.example`):

```
DATABASE_URL=...          # omit to use embedded Postgres
JWT_SECRET=dev-secret
GEMINI_API_KEY=...        # required for Advisor chat locally
APP_URL=http://localhost:3000
RESEND_API_KEY=...        # optional locally; reset links print to the server console without it
VITE_SUPABASE_URL=...     # optional; Google OAuth (see docs/oauth-plan.md)
VITE_SUPABASE_ANON_KEY=...
```

### Demo seed

```bash
npm run db:seed
```

Creates/refreshes `demo@wealthwise.local` / `DemoPass1!` with profile, goals, and sample holdings. **Local/demo only** — do not use these credentials on shared Preview/Production databases.

## Render (deprecated)

The Render blueprint (`render.yaml`) was removed. It previously ran `drizzle-kit push --force` at boot, which is unsafe for shared Postgres. Prefer Vercel + Supabase above. Free Render web services also sleep after inactivity and free Postgres expires.

## Health check

```
GET /api/ping       →   {"ok":true,"ts":...}
GET /api/keepalive  →   {"ok":true,"db":"ok","supabaseAuth":"ok|unconfigured","ts":...}
```

## Preventing Supabase Free-tier auto-pause

Supabase Free-tier projects pause after 7 days of inactivity. This repo configures a two-layer keepalive against `GET /api/keepalive` (which runs a lightweight real-table DB read and an optional Supabase Auth `/auth/v1/health` ping with `Cache-Control: no-store`):

1. **Daily Vercel Cron** (`0 6 * * *`) — emitted into `.vercel/output/config.json` by `scripts/vercel-build.mjs`. Keeps running on Production even if the GitHub repository has no commits for 60 days.
2. **GitHub Actions workflow** (`.github/workflows/keepalive.yml`) — runs every 3 days (`0 6 */3 * *`) plus manual **Actions → Run workflow** (`workflow_dispatch`), alerting via GitHub email notifications if `/api/keepalive` returns an error. Uses optional repo variable `APP_URL` (defaults to `https://wealthwise-india.vercel.app`) and optional repo secret `CRON_SECRET`.

Set `CRON_SECRET` identically in Vercel (Production) and GitHub repo secrets to restrict `/api/keepalive` to `Authorization: Bearer <CRON_SECRET>`. When unset, the endpoint falls back to IP rate limiting (10 requests / 15 minutes).

> **Note:** Supabase Free tier does not offer a formal SLA guarantee against pausing. For production reliability, upgrade to Supabase Pro or move Postgres to a provider that does not auto-pause.
