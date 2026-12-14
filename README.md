# WealthWise India

Personal finance planning app for India: goals, cash flow, tax, retirement, holdings import, and a Gemini-powered advisor.

**Stack:** Vite + React + tRPC/Hono + Postgres (Supabase) · hosted on **Vercel** · AI via **Gemini 3.8 Flash** / Vercel AI Gateway · **email/password + Google (Supabase Auth)** — setup in [`docs/oauth-plan.md`](./docs/oauth-plan.md).

## Quick start

```bash
npm install
npm run dev          # embedded Postgres + migrations + app on :3000
npm run db:seed      # optional demo login: demo@wealthwise.local / DemoPass1!
```

Copy `.env.example` → `.env` for secrets. `GEMINI_API_KEY` is needed for Advisor chat locally. Google sign-in needs Supabase Auth + `VITE_SUPABASE_*` (see [`docs/oauth-plan.md`](./docs/oauth-plan.md)).

## Scripts

| Command | Purpose |
|---------|---------|
| `npm run check` | Typecheck |
| `npm run lint` | ESLint (CI hard gate) |
| `npm test` | Vitest |
| `npm run db:generate` | Generate Drizzle migration from `db/schema.ts` |
| `npm run db:migrate` | Apply versioned migrations (`scripts/db-migrate.mjs`) |
| `npm run db:seed` | Local demo user + sample data |

## Deploy

See [HOSTING.md](./HOSTING.md) and [DEPLOY.md](./DEPLOY.md) for Vercel + Supabase setup, Preview env parity, and the safe migration workflow (no `push --force` at boot).
