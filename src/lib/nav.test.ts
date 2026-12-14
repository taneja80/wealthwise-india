import { describe, it, expect } from "vitest";
import {
  flatNavItems,
  navGroups,
  planSteps,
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

  it("orders portfolio: Import → Holdings → Allocation → MF Search", () => {
    const portfolio = navGroups.find((g) => g.id === "portfolio");
    expect(portfolio).toBeDefined();
    const paths = portfolio!.items.map((i) => i.path);
    expect(paths.indexOf("/import")).toBeLessThan(paths.indexOf("/assets"));
    expect(paths.indexOf("/assets")).toBeLessThan(paths.indexOf("/allocation"));
    expect(paths.indexOf("/allocation")).toBeLessThan(paths.indexOf("/mf-search"));
    expect(paths).toContain("/import");
    expect(paths).toContain("/assets");
    expect(paths).toContain("/allocation");
  });

  it("keeps Allocation out of the Plan group", () => {
    const plan = navGroups.find((g) => g.id === "plan");
    expect(plan!.items.map((i) => i.path)).not.toContain("/allocation");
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

  it("orders portfolio journey: import → holdings → align → funds", () => {
    expect(portfolioSteps.map((s) => s.id)).toEqual([
      "import",
      "holdings",
      "align",
      "funds",
    ]);
    expect(portfolioSteps.map((s) => s.path)).toEqual([
      "/import",
      "/assets",
      "/allocation",
      "/mf-search",
    ]);
  });

  it("orders tax journey: income → deductions → compare → act", () => {
    expect(taxSteps.map((s) => s.id)).toEqual([
      "income",
      "deductions",
      "compare",
      "act",
    ]);
  });

  it("orders plan journey: goals → cash-flow → retirement", () => {
    expect(planSteps.map((s) => s.id)).toEqual([
      "goals",
      "cash-flow",
      "retirement",
    ]);
    expect(planSteps.map((s) => s.path)).toEqual([
      "/goals",
      "/cash-flow",
      "/retirement",
    ]);
  });
});
