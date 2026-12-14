/**
 * Vercel Serverless entry. Bundled into .vercel/output by scripts/vercel-build.mjs.
 * Do not place additional *.ts handlers under /api for Vercel auto-detection —
 * this repo keeps many shared modules in api/ and uses the Build Output API.
 */
import { handle } from "hono/vercel";
import app from "./boot";

export default handle(app);
