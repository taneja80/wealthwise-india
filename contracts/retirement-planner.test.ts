import { describe, expect, it } from "vitest";
import {
  buildStreamsFromHoldings,
  computeBuckets,
  computeHardCurrencyCagr,
  getDefaultDestinations,
  projectAccumulation,
  projectInrPerUnit,
  RETIREMENT_DESTINATION_PRESETS,
  runMultiLocationRetirementPlan,
  simulateDestinationDrawdown,
  summarizeExistingHoldingsSplit,
} from "./retirement-planner";

const SAMPLE_RATES: Record<string, number> = {
  INR: 1,
  USD: 85,
  HKD: 11,
  THB: 2.5,
  AED: 23,
  EUR: 92,
  GBP: 108,
  SGD: 63,
};

describe("projectInrPerUnit & computeHardCurrencyCagr", () => {
  it("keeps INR fixed at 1 and compounds foreign FX by depreciation rate", () => {
    expect(projectInrPerUnit("INR", 10, SAMPLE_RATES, 3.5)).toBe(1);
    const usd10 = projectInrPerUnit("USD", 10, SAMPLE_RATES, 3.5);
    expect(usd10).toBeCloseTo(85 * Math.pow(1.035, 10), 4);
  });

  it("discounts INR nominal returns by INR depreciation for hard-currency CAGR", () => {
    const hardCagr = computeHardCurrencyCagr(11.5, 3.5, "INR");
    expect(hardCagr).toBeCloseTo(((1.115 / 1.035) - 1) * 100, 1);
    expect(computeHardCurrencyCagr(8.5, 3.5, "USD")).toBe(8.5);
  });
});

describe("projectAccumulation", () => {
  it("compounds INR & foreign assets and multi-currency step-up SIP streams with FX drift", () => {
    const res = projectAccumulation({
      currentAge: 40,
      retirementAge: 50,
      existingInrAssetsInr: 10_000_000,
      existingForeignAssetsInr: 8_500_000, // $100,000 at 85 INR/USD
      inrRates: SAMPLE_RATES,
      contributionPlan: {
        inrDepreciationPct: 3.5,
        existingInrReturnPct: 10,
        existingForeignReturnPct: 8,
        streams: [
          {
            id: "s-in",
            name: "India MFs",
            currency: "INR",
            monthlyAmount: 100_000,
            annualStepUpPct: 5,
            expectedReturnPct: 12,
          },
          {
            id: "s-us",
            name: "IBKR Global ETFs",
            currency: "USD",
            monthlyAmount: 2_000,
            annualStepUpPct: 5,
            expectedReturnPct: 8,
          },
        ],
      },
    });

    expect(res.yearsToRetirement).toBe(10);
    expect(res.yearlySeries).toHaveLength(11); // years 0..10
    expect(res.streamSummaries).toHaveLength(2);
    expect(res.projectedCorpusAtRetirementInr).toBeGreaterThan(18_500_000);
    expect(res.projectedCorpusAtRetirementUsd).toBeGreaterThan(0);
    expect(res.inrShareAtRetirementPct + res.foreignShareAtRetirementPct).toBeCloseTo(100, 0);
  });

  it("handles zero years to retirement cleanly without dividing by zero", () => {
    const res = projectAccumulation({
      currentAge: 60,
      retirementAge: 55,
      existingInrAssetsInr: 5_000_000,
      existingForeignAssetsInr: 0,
      inrRates: SAMPLE_RATES,
      contributionPlan: {
        inrDepreciationPct: 3.5,
        existingInrReturnPct: 8,
        existingForeignReturnPct: 8,
        streams: [],
      },
    });

    expect(res.yearsToRetirement).toBe(0);
    expect(res.projectedCorpusAtRetirementInr).toBe(5_000_000);
    expect(res.yearlySeries).toHaveLength(1);
  });
});

describe("computeBuckets", () => {
  it("inflates reserves cleanly and clamps core corpus while reporting shortfall", () => {
    const bucketsOk = computeBuckets(
      50_000_000,
      [
        {
          id: "med",
          name: "Medical",
          category: "medical",
          amountInr: 2_000_000,
          inflateToRetirement: true,
          inflationRatePct: 10,
        },
        {
          id: "flat",
          name: "Setup",
          category: "relocation",
          amountInr: 1_000_000,
          inflateToRetirement: false,
          inflationRatePct: 6,
        },
      ],
      10,
    );

    const expectedMed = Math.round(2_000_000 * Math.pow(1.1, 10));
    expect(bucketsOk.totalReservesAtRetirementInr).toBe(expectedMed + 1_000_000);
    expect(bucketsOk.coreCorpusAtRetirementInr).toBe(50_000_000 - (expectedMed + 1_000_000));
    expect(bucketsOk.reserveShortfallInr).toBe(0);

    const bucketsShort = computeBuckets(
      2_000_000,
      [
        {
          id: "big",
          name: "Large Reserve",
          category: "medical",
          amountInr: 5_000_000,
          inflateToRetirement: false,
          inflationRatePct: 0,
        },
      ],
      0,
    );
    expect(bucketsShort.coreCorpusAtRetirementInr).toBe(0);
    expect(bucketsShort.reserveShortfallInr).toBe(3_000_000);
  });
});

describe("simulateDestinationDrawdown", () => {
  it("supports owned vs renting budget toggle and marks well-funded yield plan as thriving", () => {
    const baseDest = { ...RETIREMENT_DESTINATION_PRESETS["thailand"], housingMode: "owned" as const };
    const ownedRes = simulateDestinationDrawdown({
      destination: baseDest,
      coreCorpusAtRetirementInr: 150_000_000,
      currentAge: 45,
      retirementAge: 55,
      lifeExpectancy: 85,
      inrRates: SAMPLE_RATES,
      inrDepreciationPct: 3.5,
    });

    const rentingRes = simulateDestinationDrawdown({
      destination: { ...baseDest, housingMode: "renting" },
      coreCorpusAtRetirementInr: 150_000_000,
      currentAge: 45,
      retirementAge: 55,
      lifeExpectancy: 85,
      inrRates: SAMPLE_RATES,
      inrDepreciationPct: 3.5,
    });

    expect(rentingRes.year1MonthlyGrossSpendLocal).toBeGreaterThan(
      ownedRes.year1MonthlyGrossSpendLocal,
    );
    expect(ownedRes.depletedAge).toBeNull();
    expect(ownedRes.yearsFunded).toBe(30);
    expect(ownedRes.status).toBe("thriving");
    expect(ownedRes.endingRealTodayLocal).toBeLessThan(ownedRes.endingNominalLocal);
  });

  it("detects exact depletion age when corpus is insufficient for spending needs", () => {
    const stretched = simulateDestinationDrawdown({
      destination: {
        ...RETIREMENT_DESTINATION_PRESETS["us"],
        monthlyLivingBudget: 10_000,
        monthlyRentBudget: 4_000,
        housingMode: "renting",
      },
      coreCorpusAtRetirementInr: 20_000_000, // small corpus relative to $14k/mo
      currentAge: 45,
      retirementAge: 50,
      lifeExpectancy: 85,
      inrRates: SAMPLE_RATES,
      inrDepreciationPct: 3.5,
    });

    expect(stretched.status).toBe("stretched");
    expect(stretched.depletedAge).not.toBeNull();
    expect(stretched.yearsFunded).toBeLessThan(35);
    expect(stretched.endingNominalLocal).toBe(0);
  });
});

describe("holdings helpers & orchestrator", () => {
  it("groups SIP streams from holdings and splits INR vs foreign assets", () => {
    const holdings = [
      {
        assetClass: "equity",
        currentValue: "2000000",
        monthlySip: "50000",
        expectedReturn: "12",
        currency: "INR",
        platform: "MFCentral",
      },
      {
        assetClass: "international",
        currentValue: "4250000",
        monthlySip: "170000",
        expectedReturn: "8.5",
        currency: "USD",
        platform: "IBKR",
      },
    ];

    const split = summarizeExistingHoldingsSplit(holdings, 0);
    expect(split.existingInrAssetsInr).toBe(2_000_000);
    expect(split.existingForeignAssetsInr).toBe(4_250_000);

    const streams = buildStreamsFromHoldings(holdings, SAMPLE_RATES);
    expect(streams).toHaveLength(2);
    expect(streams.find((s) => s.currency === "USD")?.monthlyAmount).toBe(2000);
    expect(streams.find((s) => s.currency === "INR")?.monthlyAmount).toBe(50000);
  });

  it("selects residency-matched default destinations and computes 3-bucket breakdown", () => {
    const hkDefaults = getDefaultDestinations("HK");
    expect(hkDefaults.map((d) => d.id)).toContain("hong-kong");

    const plan = runMultiLocationRetirementPlan({
      currentAge: 38,
      retirementAge: 52,
      lifeExpectancy: 88,
      existingInrAssetsInr: 5_000_000,
      existingForeignAssetsInr: 10_000_000,
      inrRates: SAMPLE_RATES,
      contributionPlan: {
        inrDepreciationPct: 3.5,
        existingInrReturnPct: 11,
        existingForeignReturnPct: 8.5,
        streams: [
          {
            id: "s1",
            name: "Global ETFs",
            currency: "USD",
            monthlyAmount: 3000,
            annualStepUpPct: 5,
            expectedReturnPct: 8.5,
          },
        ],
      },
      reserves: [
        {
          id: "r1",
          name: "Medical",
          category: "medical",
          amountInr: 5_000_000,
          inflateToRetirement: true,
          inflationRatePct: 8,
        },
      ],
      destinations: hkDefaults,
    });

    expect(plan.buckets.totalProjectedInr).toBe(
      plan.buckets.totalReservesAtRetirementInr +
        plan.twoYearCashRunwayInr +
        plan.longTermGrowthEngineInr,
    );
    expect(plan.destinations).toHaveLength(3);
  });
});
