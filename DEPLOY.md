# Deploy notes

## Current target: Vercel

- Build: `node scripts/vercel-build.mjs` (see `vercel.json`)
- Emits `.vercel/output` with:
  - `static/` — Vite SPA (`dist/public`)
  - `functions/api.func/` — bundled Hono/tRPC handler (`api/vercel.ts`)
- Routes: filesystem → `/api/*` to the function → SPA fallback to `index.html`

## Database

- Production DB: **Supabase Postgres** (transaction pooler, port 6543)
- Schema: Drizzle migrations under `db/migrations/`
- Do **not** run `drizzle-kit push --force` on every boot (legacy Render behavior)

## AI

- Model: **Gemini 3.8 Flash** (`gemini-3.8-flash` / Gateway `google/gemini-3.8-flash`)
- Implementation: `api/lib/llm.ts`

## Required secrets on Vercel

1. `DATABASE_URL` — Supabase pooler URI  
2. `JWT_SECRET` — session signing  
3. `GEMINI_API_KEY` — unless using Vercel AI Gateway OIDC only
