# Hosting WealthWise India

The app is a Vite React SPA + Hono/tRPC API + Postgres. **Production target is Vercel + Supabase + Gemini 3.8 Flash.**

## Production — Vercel + Supabase (recommended)

### 1. Database (Supabase)

1. Create a Supabase project (or use the existing `wealthwise-india` project).
2. Apply schema with Drizzle migrations / `npm run db:push` against the DB, or use the migrations already applied via MCP.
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
3. Set environment variables (Production + Preview):

| Variable | Required | Source |
|----------|----------|--------|
| `DATABASE_URL` | yes | Supabase pooler URI |
| `JWT_SECRET` | yes | Long random string |
| `APP_URL` | recommended | Public site origin for password-reset links (else `https://$VERCEL_URL`) |
| `RESEND_API_KEY` | yes for password reset email | [Resend](https://resend.com/api-keys) |
| `RESEND_FROM_EMAIL` | no | default `WealthWise India <onboarding@resend.dev>` |
| `GEMINI_API_KEY` | recommended* | Google AI Studio |
| `GEMINI_MODEL` | no | default `gemini-3.8-flash` |
| `AI_GATEWAY_API_KEY` | no | if using Gateway locally / without OIDC |
| `AI_GATEWAY_MODEL` | no | default `google/gemini-3.8-flash` |

\*Or rely on AI Gateway OIDC when deployed on Vercel.

4. Deploy. The app serves the SPA from CDN and `/api/*` from one Node serverless function (`maxDuration` 60s).

### Local development

```bash
npm install
npm run dev        # embedded Postgres + migrations + Vite (:3000)
```

Optional `.env`:

```
DATABASE_URL=...          # omit to use embedded Postgres
JWT_SECRET=dev-secret
GEMINI_API_KEY=...        # required for Advisor chat locally
APP_URL=http://localhost:3000
RESEND_API_KEY=...        # optional locally; reset links print to the server console without it
```

Apply the latest Drizzle migrations (includes `password_reset_tokens`) before relying on forgot-password in a shared database.

## Legacy — Render

`render.yaml` remains for reference but is no longer the recommended path (free web sleep + free Postgres expiry). Prefer Vercel + Supabase above.

## Health check

```
GET /api/ping   →   {"ok":true,"ts":...}
```
