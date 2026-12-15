import { describe, expect, it } from "vitest";
import { computeRetirementCorpusNeeded } from "./retirement-router";

describe("computeRetirementCorpusNeeded", () => {
  it("uses lifestyle inflation, post-retirement expense %, and pension/rental offsets consistently", () => {
    const corpus = computeRetirementCorpusNeeded({
      currentMonthlyExpense: 50_000,
      lifestyleInflationPct: 6,
      yearsToRetirement: 20,
      postRetirementExpensePercent: 70,
      monthlyPension: 20_000,
      rentalIncomePostRetirement: 10_000,
    });

    const expectedMonthlyAtRetire = 50_000 * Math.pow(1.06, 20) * 0.7;
    const expectedNetAnnual = Math.max(expectedMonthlyAtRetire * 12 - 30_000 * 12, 0);
    expect(corpus).toBeCloseTo(expectedNetAnnual / 0.035, 2);
  });

  it("clamps negative yearsToRetirement to 0 so expenses do not deflate backward", () => {
    const corpus = computeRetirementCorpusNeeded({
      currentMonthlyExpense: 50_000,
      lifestyleInflationPct: 6,
      yearsToRetirement: -5,
      postRetirementExpensePercent: 80,
      monthlyPension: 0,
      rentalIncomePostRetirement: 0,
    });

    expect(corpus).toBeCloseTo((50_000 * 0.8 * 12) / 0.035, 2);
  });
});
