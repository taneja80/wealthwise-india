#!/usr/bin/env node
/**
 * Vercel Build Output API (v3) builder for the Vite SPA + Hono/tRPC API.
 *
 * Why a custom builder: this repo keeps many shared modules under /api, which
 * Vercel's default "/api/*.ts = one function" convention would mis-detect.
 * We emit a single serverless function and static assets instead.
 */
import { build as esbuild } from "esbuild";
import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const output = resolve(root, ".vercel/output");
const staticDir = resolve(output, "static");
const funcDir = resolve(output, "functions/api.func");

function run(cmd, args) {
  const result = spawnSync(cmd, args, { cwd: root, stdio: "inherit", env: process.env });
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
  entryPoints: [resolve(root, "api/vercel.ts")],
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
  JSON.stringify(
    {
      runtime: "nodejs22.x",
      handler: "index.js",
      launcherType: "Nodejs",
      shouldAddHelpers: true,
      supportsResponseStreaming: true,
      maxDuration: 60,
    },
    null,
    2,
  ),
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
      routes: [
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
