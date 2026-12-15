import { describe, expect, it } from "vitest";
import {
  allocateIlliquidCoverage,
  computeEffectiveEmergencyFund,
} from "./goals-router";

describe("allocateIlliquidCoverage", () => {
  it("never double-counts illiquid assets across multiple goals and prioritizes high priority", () => {
    const coverage = allocateIlliquidCoverage(
      [
        { goalId: 1, priority: "low", shortfall: 400_000 },
        { goalId: 2, priority: "high", shortfall: 300_000 },
        { goalId: 3, priority: "medium", shortfall: 300_000 },
      ],
      500_000,
    );

    expect(coverage.get(2)).toBe(300_000);
    expect(coverage.get(3)).toBe(200_000);
    expect(coverage.get(1)).toBe(0);
    const total = Array.from(coverage.values()).reduce((s, v) => s + v, 0);
    expect(total).toBe(500_000);
  });
});

describe("computeEffectiveEmergencyFund", () => {
  it("respects financialProfiles.emergencyFund when no liquid holdings exist", () => {
    expect(computeEffectiveEmergencyFund(400_000, 0, 50_000)).toBe(450_000);
  });

  it("uses the larger of profile emergencyFund or liquid holdings plus emergency goal", () => {
    expect(computeEffectiveEmergencyFund(200_000, 350_000, 50_000)).toBe(400_000);
  });
});
