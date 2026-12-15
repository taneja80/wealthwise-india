import type { Hono } from "hono";
import type { HttpBindings } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import fs from "fs";
import path from "path";

type App = Hono<{ Bindings: HttpBindings }>;

export function resolvePublicDistPath(
  baseDir = import.meta.dirname,
  cwd = process.cwd(),
): string {
  const candidates = [
    path.resolve(baseDir, "public"),
    path.resolve(baseDir, "../../dist/public"),
    path.resolve(cwd, "dist/public"),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.resolve(dir, "index.html"))) {
      return dir;
    }
  }
  return path.resolve(cwd, "dist/public");
}

export function serveStaticFiles(app: App) {
  const distPath = resolvePublicDistPath();
  const relativeRoot = path.relative(process.cwd(), distPath) || ".";

  app.use("*", serveStatic({ root: relativeRoot }));

  app.notFound((c) => {
    const accept = c.req.header("accept") ?? "";
    if (!accept.includes("text/html")) {
      return c.json({ error: "Not Found" }, 404);
    }
    const indexPath = path.resolve(distPath, "index.html");
    if (!fs.existsSync(indexPath)) {
      return c.json({ error: "Not Found" }, 404);
    }
    const content = fs.readFileSync(indexPath, "utf-8");
    return c.html(content);
  });
}
