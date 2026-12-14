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

  pool = new Pool({
    connectionString,
    // Keep a small pool so concurrent tRPC batches / multi-tab use don't
    // serialize on a single Client (which pg does not support safely).
    max: 10,
    idleTimeoutMillis: 30_000,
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
