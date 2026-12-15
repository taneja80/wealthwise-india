import { describe, expect, it } from "vitest";
import { defaultParams, projectScenario } from "./what-if";

describe("projectScenario", () => {
  it("does not double-count SIP and surplus cash", () => {
    // Year 1: income 100k/mo -> 1.296M (with 8% growth), expenses 50k/mo -> 636k (with 6% inflation)
    // Net surplus = 660k; 15k/mo SIP = 180k invested @ 12%, remaining 480k goes to cash @ 4%.
    const base = projectScenario(
      defaultParams({
        currentSavings: 0,
        lumpsum: 0,
        monthlyIncome: 100_000,
        monthlyExpenses: 50_000,
        monthlySip: 15_000,
        expectedReturn: 12,
        inflationRate: 6,
        incomeGrowth: 8,
        sipStepUp: 0,
        horizonYears: 1,
      }),
    );

    expect(base).toHaveLength(1);
    const y1 = base[0]!;
    // Total cash inflows cannot exceed income - expenses (660k), plus 12% on 180k (21.6k) + 4% on 480k (19.2k) = 700.8k
    expect(y1.netWorth).toBeLessThan(710_000);
    expect(y1.sipContribution).toBe(180_000);
  });

  it("rewards higher SIP allocation with higher final corpus than lower SIP", () => {
    const lowSip = projectScenario(
      defaultParams({ monthlySip: 10_000, sipStepUp: 0, horizonYears: 10 }),
    );
    const highSip = projectScenario(
      defaultParams({ monthlySip: 35_000, sipStepUp: 0, horizonYears: 10 }),
    );
    expect(highSip[9]!.netWorth).toBeGreaterThan(lowSip[9]!.netWorth);
  });

  it("caps SIP at available surplus and draws down on deficits during retirement or EMI", () => {
    const deficitRun = projectScenario(
      defaultParams({
        currentSavings: 500_000,
        monthlyIncome: 50_000,
        monthlyExpenses: 50_000,
        monthlySip: 20_000,
        emiPerMonth: 30_000,
        emiEndYear: 5,
        incomeGrowth: 0,
        inflationRate: 0,
        expectedReturn: 0,
        horizonYears: 3,
      }),
    );

    expect(deficitRun[0]!.sipContribution).toBe(0);
    expect(deficitRun[0]!.netWorth).toBe(140_000); // 500k - 360k EMI deficit
    expect(deficitRun[1]!.netWorth).toBe(0); // depleted
  });
});
