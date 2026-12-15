import { describe, it, expect } from "vitest";
import { getAllocationForGoal } from "./allocation-router";

function sumPercents(
  allocations: ReturnType<typeof getAllocationForGoal>,
): number {
  return allocations.reduce((sum, a) => sum + a.allocationPercent, 0);
}

describe("getAllocationForGoal", () => {
  it("keeps short-horizon goals mostly in debt/liquid", () => {
    const allocations = getAllocationForGoal("travel", 2, "medium", 10_000);
    expect(sumPercents(allocations)).toBe(100);
    const byClass = Object.fromEntries(
      allocations.map((a) => [a.assetClass, a.allocationPercent]),
    );
    expect(byClass.debt).toBeGreaterThanOrEqual(60);
    expect(byClass.equity ?? 0).toBeLessThanOrEqual(10);
  });

  it("raises equity for long-horizon retirement goals", () => {
    const base = getAllocationForGoal("wealth", 20, "medium", 20_000);
    const retirement = getAllocationForGoal("retirement", 20, "medium", 20_000);
    const baseEquity = base.find((a) => a.assetClass === "equity")?.allocationPercent ?? 0;
    const retEquity =
      retirement.find((a) => a.assetClass === "equity")?.allocationPercent ?? 0;
    expect(retEquity).toBeGreaterThan(baseEquity);
    expect(sumPercents(retirement)).toBe(100);
  });

  it("forces emergency goals toward liquid with zero real estate or international", () => {
    const allocations = getAllocationForGoal("emergency", 10, "medium", 5_000);
    expect(sumPercents(allocations)).toBe(100);
    const byClass = Object.fromEntries(
      allocations.map((a) => [a.assetClass, a.allocationPercent]),
    );
    expect(byClass.liquid).toBe(50);
    expect(byClass.equity).toBe(5);
    expect(byClass.real_estate ?? 0).toBe(0);
    expect(byClass.international ?? 0).toBe(0);
    // liquid should dominate every other class
    for (const [cls, pct] of Object.entries(byClass)) {
      if (cls !== "liquid") expect(pct).toBeLessThan(byClass.liquid);
    }
  });

  it("never increases equity for high-priority short-term goals and assigns conservative risk", () => {
    const shortHigh = getAllocationForGoal("travel", 2, "high", 10_000);
    const byClass = Object.fromEntries(
      shortHigh.map((a) => [a.assetClass, a.allocationPercent]),
    );
    expect(byClass.equity).toBeLessThanOrEqual(5);
    expect(shortHigh[0]?.riskLevel).toBe("conservative");

    const emergencyHigh = getAllocationForGoal("emergency", 10, "high", 5_000);
    const emergencyEquity =
      emergencyHigh.find((a) => a.assetClass === "equity")?.allocationPercent ?? 0;
    expect(emergencyEquity).toBe(5);
    expect(emergencyHigh[0]?.riskLevel).toBe("conservative");
  });

  it("sizes recommended amounts from SIP × years", () => {
    const allocations = getAllocationForGoal("home", 5, "medium", 10_000);
    // 10k/mo × 12 × 5 = 6L total contribution
    const totalRecommended = allocations.reduce(
      (sum, a) => sum + a.recommendedAmount,
      0,
    );
    expect(totalRecommended).toBe(600_000);
  });

  it("omits zero-percent asset classes", () => {
    const allocations = getAllocationForGoal("travel", 2, "medium", 1_000);
    expect(allocations.every((a) => a.allocationPercent > 0)).toBe(true);
  });
});
