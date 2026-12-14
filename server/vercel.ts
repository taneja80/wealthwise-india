/**
 * Vercel Serverless entry. Bundled into .vercel/output by scripts/vercel-build.mjs.
 * Backend sources live under /server so Vercel does not auto-detect one function
 * per file (Hobby plan limit). HTTP routes remain /api/*.
 */
import { handle } from "hono/vercel";
import app from "./boot";
import { toAbsoluteFetchRequest } from "./lib/absolute-request";

const honoHandle = handle(app);

/**
 * Normalize the incoming Request before Hono/tRPC see it.
 * Vercel sometimes provides a path-only URL and/or non-Web Headers, which breaks
 * tRPC (`new URL(req.url)`) and Hono `bodyLimit` (`headers.has`).
 */
export default function handler(req: Request) {
  return honoHandle(toAbsoluteFetchRequest(req));
}
