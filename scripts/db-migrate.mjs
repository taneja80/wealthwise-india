#!/usr/bin/env node
/**
 * Apply versioned Drizzle migrations under db/migrations/.
 *
 * Prefer this over `drizzle-kit push` / `--force` for shared databases
 * (Supabase Production and Preview). Safe to re-run: already-applied
 * migrations are skipped via the drizzle journal table.
 *
 * Usage:
 *   DATABASE_URL=postgresql://... node scripts/db-migrate.mjs
 *   npm run db:migrate
 *
 * On Vercel: do NOT run migrations at serverless boot. Run manually (or from
 * a one-off CI job) against Production / Preview DATABASE_URL after schema
 * changes land. See HOSTING.md and DEPLOY.md.
 */
import "dotenv/config";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const migrationsFolder = resolve(root, "db/migrations");

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("[db-migrate] DATABASE_URL is required");
  process.exit(1);
}

if (
  process.argv.includes("--force") ||
  process.env.DRIZZLE_PUSH_FORCE === "1"
) {
  console.error(
    "[db-migrate] Refusing --force / push. Use versioned migrations only.",
  );
  process.exit(1);
}

const client = new pg.Client({ connectionString });
try {
  await client.connect();
  console.log("[db-migrate] applying migrations from db/migrations …");
  await migrate(drizzle(client), { migrationsFolder });
  console.log("[db-migrate] done");
} catch (err) {
  console.error("[db-migrate] failed:", err);
  process.exit(1);
} finally {
  await client.end().catch(() => undefined);
}
