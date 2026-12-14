import { describe, it, expect } from "vitest";
import {
  flatNavItems,
  navGroups,
  portfolioSteps,
  setupSteps,
  taxSteps,
} from "./nav";

describe("navGroups", () => {
  it("covers the customer journey groups in order", () => {
    expect(navGroups.map((g) => g.id)).toEqual([
      "overview",
      "plan",
      "portfolio",
      "tools",
      "account",
    ]);
  });

  it("keeps Import and Holdings adjacent in the portfolio group", () => {
    const portfolio = navGroups.find((g) => g.id === "portfolio");
    expect(portfolio).toBeDefined();
    const paths = portfolio!.items.map((i) => i.path);
    expect(paths.indexOf("/import")).toBeLessThan(paths.indexOf("/assets"));
    expect(paths).toContain("/import");
    expect(paths).toContain("/assets");
  });

  it("exposes unique paths across flatNavItems", () => {
    const paths = flatNavItems.map((i) => i.path);
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toContain("/dashboard");
    expect(paths).toContain("/advisor");
  });
});

describe("setup and portfolio steps", () => {
  it("orders onboarding: profile → financial → goals", () => {
    expect(setupSteps.map((s) => s.path)).toEqual([
      "/profile-setup",
      "/financial-profile",
      "/goals",
    ]);
  });

  it("orders portfolio journey: import → holdings", () => {
    expect(portfolioSteps.map((s) => s.id)).toEqual(["import", "holdings"]);
    expect(portfolioSteps.map((s) => s.path)).toEqual(["/import", "/assets"]);
  });

  it("orders tax journey: income → deductions → compare → act", () => {
    expect(taxSteps.map((s) => s.id)).toEqual([
      "income",
      "deductions",
      "compare",
      "act",
    ]);
  });
});
