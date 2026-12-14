/**
 * Vercel Serverless entry. Bundled into .vercel/output by scripts/vercel-build.mjs.
 * Backend sources live under /server so Vercel does not auto-detect one function
 * per file (Hobby plan limit). HTTP routes remain /api/*.
 *
 * Must be a Web fetch handler (Request → Response). The Build Output
 * `.vc-config.json` sets `useWebApi: true` so the Node launcher honors the
 * returned Response; without that flag requests hang until the 60s timeout.
 */
import { handle } from "hono/vercel";
import app from "./boot";
import { toAbsoluteFetchRequest } from "./lib/absolute-request";

const honoHandle = handle(app);

/** Catch-all Web Standard handler (all methods /api/*). */
export async function fetch(req: Request): Promise<Response> {
  // Normalize path-only URL + Node IncomingHttpHeaders before Hono/tRPC.
  return honoHandle(toAbsoluteFetchRequest(req));
}

export default { fetch };
