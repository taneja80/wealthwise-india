/**
 * Vercel Serverless entry. Bundled into .vercel/output by scripts/vercel-build.mjs.
 * Backend sources live under /server so Vercel does not auto-detect one function
 * per file (Hobby plan limit). HTTP routes remain /api/*.
 */
import { handle } from "hono/vercel";
import app from "./boot";

export default handle(app);
