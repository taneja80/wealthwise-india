import { describe, expect, it } from "vitest";
import { OAUTH_MESSAGES } from "./oauth-link";

describe("OAUTH_MESSAGES", () => {
  it("keeps user-facing copy stable", () => {
    expect(OAUTH_MESSAGES.emailRequired.toLowerCase()).toContain("email");
    expect(OAUTH_MESSAGES.invalidToken.toLowerCase()).toContain("try again");
    expect(OAUTH_MESSAGES.notConfigured.toLowerCase()).toContain("not configured");
  });
});
