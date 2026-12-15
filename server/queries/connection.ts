import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "@db/schema";
import * as relations from "@db/relations";

const fullSchema = { ...schema, ...relations };

let pool: Pool | undefined;
let instance: ReturnType<typeof createDrizzle> | undefined;
let initPromise: Promise<ReturnType<typeof createDrizzle>> | undefined;

function createDrizzle() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is required");
  }

  // On Vercel (and other serverless hosts) keep the pool tiny. Prefer a
  // Supabase/Neon *transaction* pooler URL in DATABASE_URL.
  const isServerless = Boolean(process.env.VERCEL) || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);

  pool = new Pool({
    connectionString,
    max: isServerless ? 3 : 10,
    idleTimeoutMillis: isServerless ? 5_000 : 30_000,
    connectionTimeoutMillis: 10_000,
    // PgBouncer transaction mode does not support prepared statements.
    ...(connectionString.includes("pooler.supabase.com") ||
    connectionString.includes("pgbouncer=true")
      ? { allowExitOnIdle: isServerless }
      : {}),
  });

  pool.on("error", (err) => {
    console.error("[db] Idle pool client error:", err.message);
  });

  const db = drizzle(pool, { schema: fullSchema });
  initPromise = pool
    .query("SELECT 1")
    .then(() => db)
    .catch((error) => {
      instance = undefined;
      initPromise = undefined;
      const failedPool = pool;
      pool = undefined;
      void failedPool?.end().catch(() => undefined);
      throw error;
    });

  return db;
}

export function getDb() {
  if (!instance) {
    instance = createDrizzle();
  }
  return instance;
}

export async function ensureDbReady() {
  if (!instance) {
    getDb();
  }
  if (!initPromise) {
    throw new Error("Database initialization failed");
  }
  await initPromise;
  return instance!;
}
