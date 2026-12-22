#!/usr/bin/env node
/**
 * Vercel Build Output API (v3) builder for the Vite SPA + Hono/tRPC API.
 *
 * Why a custom builder: backend sources live under /server (not /api) so Vercel
 * Hobby does not auto-create one function per file. We emit a single serverless
 * function that still serves HTTP routes under /api/*.
 */
import { build as esbuild } from "esbuild";
import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");

/** @see scripts/vercel-func-config.json — useWebApi is required for Hono Response. */
const vercelFuncConfig = JSON.parse(
  readFileSync(resolve(__dirname, "vercel-func-config.json"), "utf8"),
);
const output = resolve(root, ".vercel/output");
const staticDir = resolve(output, "static");
const funcDir = resolve(output, "functions/api.func");

function run(cmd, args) {
  const result = spawnSync(cmd, args, {
    cwd: root,
    stdio: "inherit",
    env: process.env,
    shell: process.platform === "win32",
  });
  if (result.error) {
    console.error("[vercel-build] command failed:", result.error);
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

rmSync(output, { recursive: true, force: true });
mkdirSync(staticDir, { recursive: true });
mkdirSync(funcDir, { recursive: true });

console.log("[vercel-build] vite build…");
run("npx", ["vite", "build"]);

const viteOut = resolve(root, "dist/public");
if (!existsSync(viteOut)) {
  console.error("[vercel-build] missing dist/public — vite build failed?");
  process.exit(1);
}
cpSync(viteOut, staticDir, { recursive: true });

console.log("[vercel-build] bundling Hono API…");
await esbuild({
  entryPoints: [resolve(root, "server/vercel.ts")],
  outfile: resolve(funcDir, "index.js"),
  platform: "node",
  target: "node22",
  format: "cjs",
  bundle: true,
  // Don't try to bundle optional native deps incorrectly
  external: ["pg-native"],
  logLevel: "info",
});

writeFileSync(
  resolve(funcDir, ".vc-config.json"),
  JSON.stringify(vercelFuncConfig, null, 2),
);

writeFileSync(
  resolve(funcDir, "package.json"),
  JSON.stringify({ type: "commonjs" }, null, 2),
);

writeFileSync(
  resolve(output, "config.json"),
  JSON.stringify(
    {
      version: 3,
      crons: [
        {
          path: "/api/keepalive",
          schedule: "0 6 * * *",
        },
      ],
      routes: [
        {
          src: "/(.*)",
          headers: {
            "X-Content-Type-Options": "nosniff",
            "X-Frame-Options": "DENY",
            "Referrer-Policy": "strict-origin-when-cross-origin",
            "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
          },
          continue: true,
        },
        { handle: "filesystem" },
        { src: "^/api(?:/.*)?$", dest: "/api" },
        { src: "/(.*)", dest: "/index.html" },
      ],
    },
    null,
    2,
  ),
);

console.log("[vercel-build] done → .vercel/output");
