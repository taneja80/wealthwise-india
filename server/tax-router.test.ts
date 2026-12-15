import { describe, it, expect } from "vitest";
import {
  applyRebate,
  calculateNewRegimeTaxableIncome,
  calculateOldRegimeDeductions,
  calculateOldRegimeTaxableIncome,
  calculateTax,
  compareTaxRegimes,
  getMarginalRate,
  NEW_REGIME_REBATE_LIMIT,
  NEW_REGIME_SLABS,
  OLD_REGIME_REBATE_LIMIT,
  OLD_REGIME_SLABS,
} from "./tax-router";

describe("calculateTax", () => {
  it("applies 4% cess on top of slab tax", () => {
    // ₹3L taxable under old regime: ₹50k @ 5% = 2500 → +4% cess = 2600
    const tax = calculateTax(300_000, OLD_REGIME_SLABS);
    expect(tax).toBeCloseTo(2600, 0);
  });

  it("returns 0 for income in the zero slab", () => {
    expect(calculateTax(200_000, OLD_REGIME_SLABS)).toBe(0);
    expect(calculateTax(350_000, NEW_REGIME_SLABS)).toBe(0);
  });
});

describe("deductions and taxable income", () => {
  it("caps 80C at 1.5L and 80D self at 25k", () => {
    const deductions = calculateOldRegimeDeductions({
      section80c: "200000",
      section80dSelf: "40000",
      section80dParents: "0",
      section80ccd1b: "0",
      section24b: "0",
      section80e: "0",
      section80g: "0",
      hraExemption: "0",
      ltaClaimed: false,
      parentsSeniorCitizen: false,
    });
    expect(deductions).toBe(150_000 + 25_000);
  });

  it("allows 50k parent 80D when parents are senior citizens", () => {
    const deductions = calculateOldRegimeDeductions({
      section80c: "0",
      section80dSelf: "0",
      section80dParents: "60000",
      section80ccd1b: "0",
      section24b: "0",
      section80e: "0",
      section80g: "0",
      hraExemption: "0",
      ltaClaimed: false,
      parentsSeniorCitizen: true,
    });
    expect(deductions).toBe(50_000);
  });

  it("subtracts standard deduction and optional NPS employer contrib", () => {
    const withoutNps = calculateOldRegimeTaxableIncome(1_200_000, 150_000, {
      hasNps: false,
    });
    // 12L - 50k std - 1.5L deductions
    expect(withoutNps).toBe(1_000_000);

    const withNps = calculateOldRegimeTaxableIncome(1_200_000, 150_000, {
      hasNps: true,
    });
    // also minus min(10% of 12L, 75k) = 75k
    expect(withNps).toBe(925_000);
  });

  it("uses ₹75k standard deduction in the new regime", () => {
    expect(calculateNewRegimeTaxableIncome(1_200_000)).toBe(1_125_000);
  });
});

describe("rebates and marginal rates", () => {
  it("zeros tax under section 87A rebate limits", () => {
    expect(applyRebate(10_000, 400_000, OLD_REGIME_REBATE_LIMIT)).toBe(0);
    expect(applyRebate(10_000, 1_000_000, NEW_REGIME_REBATE_LIMIT)).toBe(0);
    expect(applyRebate(50_000, 600_000, OLD_REGIME_REBATE_LIMIT)).toBe(50_000);
  });

  it("returns the correct marginal slab rate", () => {
    expect(getMarginalRate(200_000, OLD_REGIME_SLABS)).toBe(0);
    expect(getMarginalRate(400_000, OLD_REGIME_SLABS)).toBe(0.05);
    expect(getMarginalRate(2_000_000, OLD_REGIME_SLABS)).toBe(0.3);
  });
});

describe("compareTaxRegimes", () => {
  it("recommends new regime when deductions are near zero", () => {
    const result = compareTaxRegimes(1_800_000, {
      regime: "old",
      section80c: "0",
      section80dSelf: "0",
      section80dParents: "0",
      section80ccd1b: "0",
      section24b: "0",
      section80e: "0",
      section80g: "0",
      hraExemption: "0",
      ltaClaimed: false,
      hasNps: false,
      hasHealthInsurance: false,
      parentsSeniorCitizen: false,
    });

    expect(result.annualIncome).toBe(1_800_000);
    expect(result.recommendedRegime).toBe("new");
    expect(result.newRegime.taxPayable).toBeLessThan(result.oldRegime.taxPayable);
    expect(result.unused80c).toBe(150_000);
    expect(result.suggestions.some((s) => s.includes("NPS"))).toBe(true);
    expect(result.nextSteps.some((s) => s.id === "switch-regime")).toBe(true);
    expect(result.nextSteps.some((s) => s.id === "maximize-80c")).toBe(true);
    expect(result.nextSteps.find((s) => s.id === "switch-regime")?.apply).toEqual({
      type: "regime",
      value: "new",
    });
    expect(result.oldRegime.marginalRate).toBeGreaterThanOrEqual(0);
    expect(result.chosenRegime).toBe("old");
  });

  it("prefers old regime when deductions are maximized", () => {
    const result = compareTaxRegimes(1_800_000, {
      regime: "old",
      section80c: "150000",
      section80dSelf: "25000",
      section80dParents: "25000",
      section80ccd1b: "50000",
      section24b: "200000",
      section80e: "0",
      section80g: "0",
      hraExemption: "100000",
      ltaClaimed: true,
      hasNps: true,
      hasHealthInsurance: true,
      parentsSeniorCitizen: false,
    });

    expect(result.unused80c).toBe(0);
    expect(result.unusedNps).toBe(0);
    expect(result.recommendedRegime).toBe("old");
    expect(result.oldRegime.taxPayable).toBeLessThanOrEqual(result.newRegime.taxPayable);
    expect(result.nextSteps.some((s) => s.id === "switch-regime")).toBe(false);
    expect(result.nextSteps.some((s) => s.id === "ask-advisor")).toBe(true);
  });

  it("applies Section 87A marginal relief just above ₹12L taxable income in the new regime", () => {
    // Annual income ₹12,85,000 - ₹75,000 std deduction = ₹12,10,000 taxable (₹10,000 over ₹12L)
    const result = compareTaxRegimes(1_285_000, {
      regime: "new",
    });

    expect(result.newRegime.taxableIncome).toBe(1_210_000);
    // Without marginal relief, tax would be ₹61,500 + 4% = ₹63,960. With relief: ₹10,000 + 4% = ₹10,400.
    expect(result.newRegime.taxPayable).toBe(10_400);
  });

  it("applies surcharge for high incomes above ₹50L", () => {
    const low = compareTaxRegimes(5_075_000, { regime: "new" }); // taxable ₹50L (no surcharge)
    const high = compareTaxRegimes(6_075_000, { regime: "new" }); // taxable ₹60L (10% surcharge)

    // Base slab tax on ₹50L = ₹1,080,000 -> +4% cess = ₹1,123,200
    expect(low.newRegime.taxPayable).toBe(1_123_200);
    // Base slab tax on ₹60L = ₹1,380,000 -> +10% surcharge = ₹1,518,000 -> +4% cess = ₹1,578,720
    expect(high.newRegime.taxPayable).toBe(1_578_720);
  });
});
