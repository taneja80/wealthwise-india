import { describe, expect, it } from "vitest";
import { vercelFuncConfig } from "../scripts/vercel-func-config.mjs";

describe("vercelFuncConfig", () => {
  it("opts into Web Request/Response so Hono Response is not ignored", () => {
    // Production regression after #13: without useWebApi, Vercel logged
    // "default export returned a Response" / "returns are ignored", then
    // "Task timed out after 60 seconds" for localAuth.register / me / oauthStatus.
    expect(vercelFuncConfig.useWebApi).toBe(true);
    expect(vercelFuncConfig.launcherType).toBe("Nodejs");
    expect(vercelFuncConfig.handler).toBe("index.js");
    expect(vercelFuncConfig.runtime).toBe("nodejs22.x");
  });
});
