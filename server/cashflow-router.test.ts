import { describe, it, expect } from "vitest";
import { calculateCashFlows } from "./cashflow-router";

type TestGoal = {
  id: number;
  targetAmount: number;
  currentAmount: number;
  timelineYears: number;
  monthlyContribution: number;
  expectedReturn: number;
  name: string;
};

function makeGoal(overrides: Partial<TestGoal> = {}): TestGoal {
  return {
    id: 1,
    targetAmount: 1_000_000,
    currentAmount: 0,
    timelineYears: 10,
    monthlyContribution: 10_000,
    expectedReturn: 8,
    name: "House",
    ...overrides,
  };
}

describe("calculateCashFlows goal contributions", () => {
  it("keys contributions by goal id so same-named goals do not overwrite each other", () => {
    const goalList = [
      makeGoal({ id: 1, name: "House", monthlyContribution: 10_000 }),
      makeGoal({ id: 2, name: "House", monthlyContribution: 5_000 }),
    ];

    const projections = calculateCashFlows(
      30,
      200_000,
      80_000,
      1_000_000,
      0,
      1,
      "moderate",
      goalList,
      60,
    );

    const contributions = projections[0].goalContributions;
    expect(Object.keys(contributions).sort()).toEqual(["1", "2"]);
    expect(contributions["1"]).toBe(120_000);
    expect(contributions["2"]).toBe(60_000);

    // Savings must reflect BOTH contributions: 2.4M income - 0.96M expenses - 180k goals
    expect(projections[0].savings).toBe(2_400_000 - 960_000 - 180_000);
  });

  it("omits goals whose timeline has ended", () => {
    const goalList = [
      makeGoal({ id: 1, timelineYears: 1 }),
      makeGoal({ id: 2, timelineYears: 3 }),
    ];

    const projections = calculateCashFlows(
      30,
      200_000,
      80_000,
      1_000_000,
      0,
      3,
      "moderate",
      goalList,
      60,
    );

    expect(projections).toHaveLength(3);
    expect(Object.keys(projections[0].goalContributions).sort()).toEqual(["1", "2"]);
    expect(Object.keys(projections[1].goalContributions)).toEqual(["2"]);
    expect(Object.keys(projections[2].goalContributions)).toEqual(["2"]);
  });

  it("produces an empty contribution map when there are no goals", () => {
    const projections = calculateCashFlows(
      30,
      200_000,
      80_000,
      1_000_000,
      0,
      1,
      "moderate",
      [],
      60,
    );

    expect(projections[0].goalContributions).toEqual({});
  });

  it("does not invent investment cash when goal SIPs exceed surplus", () => {
    // Annual income 1.2M, expenses 1.0M → available 0.2M
    // Goals ask for 0.6M/year → shortfall; investments must cap at available.
    const goalList = [
      makeGoal({ id: 1, monthlyContribution: 50_000 }), // 600k/year
    ];

    const projections = calculateCashFlows(
      30,
      100_000,
      83_333.333333, // ~1M/year expenses
      500_000,
      0,
      1,
      "moderate",
      goalList,
      60,
    );

    const year1 = projections[0];
    const available = year1.income - year1.expenses;
    expect(year1.savings).toBeLessThan(0);
    expect(year1.investments).toBeLessThanOrEqual(available);
    expect(year1.investments).toBeGreaterThan(0);
    // Planned goal contribution is still recorded for shortfall visibility
    expect(year1.goalContributions["1"]).toBe(600_000);
  });

  it("invests nothing when expenses already exceed income", () => {
    const goalList = [makeGoal({ id: 1, monthlyContribution: 10_000 })];

    const projections = calculateCashFlows(
      30,
      50_000, // 600k income
      80_000, // 960k expenses
      100_000,
      0,
      1,
      "moderate",
      goalList,
      60,
    );

    expect(projections[0].investments).toBe(0);
    expect(projections[0].savings).toBeLessThan(0);
  });

  it("uses contribution-weighted expected returns for net-worth growth", () => {
    const lowReturn = calculateCashFlows(
      30,
      200_000,
      50_000,
      1_000_000,
      0,
      1,
      "moderate",
      [makeGoal({ id: 1, monthlyContribution: 20_000, expectedReturn: 4 })],
      60,
    );
    const highReturn = calculateCashFlows(
      30,
      200_000,
      50_000,
      1_000_000,
      0,
      1,
      "moderate",
      [makeGoal({ id: 1, monthlyContribution: 20_000, expectedReturn: 12 })],
      60,
    );

    expect(highReturn[0].netWorth).toBeGreaterThan(lowReturn[0].netWorth);
  });

  it("draws down net worth when expenses exceed income during deficits", () => {
    const projections = calculateCashFlows(
      59,
      100_000,
      100_000,
      1_000_000,
      0,
      3,
      "moderate",
      [],
      60,
      { postRetirementExpensePercent: 70 },
    );

    // Year 1: age 60 (retired) -> income drops 70% (360k), expenses drop 30% (840k) -> deficit 480k
    expect(projections[0].netWorth).toBeLessThan(1_000_000);
    expect(projections[2].netWorth).toBeLessThan(projections[0].netWorth);
  });

  it("does not grow negative net worth with positive investment returns", () => {
    const projections = calculateCashFlows(
      30,
      50_000,
      50_000,
      0,
      1_000_000,
      2,
      "moderate",
      [],
      60,
    );

    // Income == expenses in year 1 -> available 0, net worth stays -1,000,000 (not -1,070,000)
    expect(projections[0].netWorth).toBe(-1_000_000);
  });

  it("uses pension and rental income from retirementOptions after retirement age", () => {
    const projections = calculateCashFlows(
      59,
      100_000,
      50_000,
      2_000_000,
      0,
      1,
      "moderate",
      [],
      60,
      {
        postRetirementExpensePercent: 80,
        monthlyPension: 40_000,
        rentalIncomePostRetirement: 20_000,
      },
    );

    expect(projections[0].income).toBe(720_000); // (40k + 20k) * 12
    expect(projections[0].expenses).toBe(480_000); // 600k * 0.80
  });
});
