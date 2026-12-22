# Deploy notes

## Current target: Vercel

- Build: `node scripts/vercel-build.mjs` (see `vercel.json`)
- Emits `.vercel/output` with:
  - `static/` — Vite SPA (`dist/public`)
  - `functions/api.func/` — bundled Hono/tRPC handler (`server/vercel.ts`)
- Routes: filesystem → `/api/*` to the function → SPA fallback to `index.html`
- Backend source lives in `server/` (not `api/`) to avoid Vercel Hobby’s 12-function limit from auto-detecting every file

## Database migrations

- Production DB: **Supabase Postgres** (transaction pooler, port 6543)
- Schema source of truth: versioned SQL under `db/migrations/` + Drizzle journal
- Apply with:

  ```bash
  DATABASE_URL='…pooler…:6543/postgres?pgbouncer=true' npm run db:migrate
  ```

  (`scripts/db-migrate.mjs` — idempotent; refuses `--force` push workflows)

- **Do not** run `drizzle-kit push --force` on every boot (legacy Render behavior; blueprint removed)
- **Do not** migrate inside the Vercel serverless function or build by default — apply migrations as an explicit ops step against Production (and Preview if separate)

## Preview parity checklist

Before expecting a PR Deploy Preview to work end-to-end, confirm in Vercel env (Preview scope):

- [ ] `DATABASE_URL`
- [ ] `JWT_SECRET`
- [ ] `GEMINI_API_KEY` (or AI Gateway OIDC on Preview)
- [ ] Migrations applied on the Preview database when schema changed
- [ ] Optional: `RESEND_API_KEY` / `APP_URL` for reset-email flows
- [ ] Optional Google OAuth: `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` (+ `SUPABASE_*`) and Supabase redirect allow list for the Preview `/auth/callback` (see `docs/oauth-plan.md`)

Values are set in the Vercel dashboard only — never commit them.

## AI

- Model: **Gemini 3.8 Flash** (`gemini-3.8-flash` / Gateway `google/gemini-3.8-flash`)
- Implementation: `server/lib/llm.ts`

## Required secrets on Vercel

1. `DATABASE_URL` — Supabase pooler URI  
2. `JWT_SECRET` — session signing  
3. `GEMINI_API_KEY` — unless using Vercel AI Gateway OIDC only  
4. For Google sign-in: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and preferably `SUPABASE_URL` / `SUPABASE_ANON_KEY` (see `docs/oauth-plan.md`)
5. Optional: `CRON_SECRET` — secures `GET /api/keepalive` (sent automatically by Vercel Cron as `Authorization: Bearer <CRON_SECRET>`)

## Preventing Supabase Free-tier auto-pause

- `GET /api/keepalive` runs a lightweight real-table DB read and an optional Supabase Auth `/auth/v1/health` ping (`Cache-Control: no-store`, optional `CRON_SECRET`, IP rate-limited when `CRON_SECRET` is unset).
- **Daily Vercel Cron** (`0 6 * * *`) is emitted into `.vercel/output/config.json` by `scripts/vercel-build.mjs` so it keeps running even if the GitHub repo has no commits for 60 days.
- **GitHub Actions backup** (`.github/workflows/keepalive.yml`) pings `/api/keepalive` every 3 days (`0 6 */3 * *`) and supports manual `workflow_dispatch`, sending failure alerts if Supabase ever goes down. It honors optional repo variable `APP_URL` and repo secret `CRON_SECRET`.
- **Note:** Supabase Free tier does not provide a formal SLA guarantee against pausing. For production reliability, upgrade to Supabase Pro or use a non-pausing Postgres provider.
