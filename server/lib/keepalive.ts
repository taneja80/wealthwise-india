import { timingSafeEqual } from "node:crypto";
import { localUsers } from "@db/schema";
import { ensureDbReady } from "../queries/connection";

export type KeepaliveResult = {
  ok: boolean;
  db: "ok" | "error";
  supabaseAuth: "ok" | "error" | "unconfigured";
  ts: number;
};

/**
 * Constant-time check for `Authorization: Bearer <CRON_SECRET>`.
 * When no secret is configured, returns true so callers can fall back to IP rate limiting.
 */
export function verifyCronSecret(
  authHeader: string | null | undefined,
  expectedSecret: string,
): boolean {
  if (!expectedSecret) {
    return true;
  }
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return false;
  }
  const provided = Buffer.from(authHeader.slice("Bearer ".length), "utf8");
  const expected = Buffer.from(expectedSecret, "utf8");
  if (provided.byteLength !== expected.byteLength) {
    return false;
  }
  return timingSafeEqual(provided, expected);
}

/**
 * Perform a lightweight real-table DB read and optional Supabase Auth health check
 * to keep Free-tier Supabase projects active without exposing internal error details.
 */
export async function runKeepalive(): Promise<KeepaliveResult> {
  let dbStatus: "ok" | "error" = "error";
  try {
    const db = await ensureDbReady();
    await db.select({ id: localUsers.id }).from(localUsers).limit(1);
    dbStatus = "ok";
  } catch (err) {
    console.error("[keepalive] database check failed:", err instanceof Error ? err.message : String(err));
  }

  let supabaseAuth: "ok" | "error" | "unconfigured" = "unconfigured";
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "")
    .trim()
    .replace(/\/$/, "");
  const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "")
    .trim();

  if (supabaseUrl && supabaseAnonKey) {
    try {
      const res = await fetch(`${supabaseUrl}/auth/v1/health`, {
        method: "GET",
        headers: { apikey: supabaseAnonKey },
        signal: AbortSignal.timeout(5_000),
      });
      if (res.ok) {
        supabaseAuth = "ok";
      } else {
        console.warn(`[keepalive] supabase auth health check returned HTTP ${res.status}`);
        supabaseAuth = "error";
      }
    } catch (err) {
      console.warn(
        "[keepalive] supabase auth health check failed:",
        err instanceof Error ? err.message : String(err),
      );
      supabaseAuth = "error";
    }
  }

  return {
    ok: dbStatus === "ok" && supabaseAuth !== "error",
    db: dbStatus,
    supabaseAuth,
    ts: Date.now(),
  };
}
