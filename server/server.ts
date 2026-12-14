/**
 * Long-running Node entry (Render / `npm start`).
 * Vercel uses server/vercel.ts instead and must not import this file.
 */
import app from "./boot";
import { env } from "./lib/env";

if (env.isProduction && !env.isVercel) {
  const { serve } = await import("@hono/node-server");
  const { serveStaticFiles } = await import("./lib/vite");
  serveStaticFiles(app);

  const port = parseInt(process.env.PORT || "3000");
  serve({ fetch: app.fetch, port }, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}
