import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("vercelFuncConfig", () => {
  it("opts into Web Request/Response so Hono Response is not ignored", () => {
    // Production regression after #13: without useWebApi, Vercel logged
    // "default export returned a Response" / "returns are ignored", then
    // "Task timed out after 60 seconds" for localAuth.register / me / oauthStatus.
    const config = JSON.parse(
      readFileSync(resolve(import.meta.dirname, "../scripts/vercel-func-config.json"), "utf8"),
    ) as {
      useWebApi: boolean;
      launcherType: string;
      handler: string;
      runtime: string;
    };

    expect(config.useWebApi).toBe(true);
    expect(config.launcherType).toBe("Nodejs");
    expect(config.handler).toBe("index.js");
    expect(config.runtime).toBe("nodejs22.x");
  });

  it("emits a daily Vercel Cron for /api/keepalive in Build Output config.json", () => {
    const buildScript = readFileSync(
      resolve(import.meta.dirname, "../scripts/vercel-build.mjs"),
      "utf8",
    );

    expect(buildScript).toContain("crons:");
    expect(buildScript).toContain('path: "/api/keepalive"');
    expect(buildScript).toContain('schedule: "0 6 * * *"');
  });
});
