import { describe, expect, it } from "vitest";
import {
  computeCrossBorderGuardrails,
  computeLtcgHarvestingPlan,
  computeRebalanceOrders,
  generateActionChecklist,
  LTCG_ANNUAL_EXEMPTION_INR,
  type IntelligenceHolding,
} from "./portfolio-intelligence";

const SAMPLE_RATES: Record<string, number> = {
  INR: 1,
  USD: 85,
  HKD: 11,
};

describe("computeLtcgHarvestingPlan", () => {
  it("caps tax-free harvest at ₹1.25L and prioritizes regular / high-TER funds", () => {
    const holdings: IntelligenceHolding[] = [
      {
        id: 1,
        instrument: "HDFC Flexi Cap - Direct Growth",
        assetClass: "equity",
        currentValue: "1000000",
        investedAmount: "800000", // 200k gain, 20% gain ratio
        taxTreatment: "equity_ltcg",
        currency: "INR",
        country: "IN",
        terPercent: "0.70",
      },
      {
        id: 2,
        instrument: "SBI Bluechip - Regular Growth",
        assetClass: "equity",
        currentValue: "500000",
        investedAmount: "400000", // 100k gain, 20% gain ratio
        taxTreatment: "equity_ltcg",
        currency: "INR",
        country: "IN",
        terPercent: "1.65",
      },
    ];

    const plan = computeLtcgHarvestingPlan(holdings);
    expect(plan.annualExemptionLimitInr).toBe(LTCG_ANNUAL_EXEMPTION_INR);
    expect(plan.recommendedHarvestGainInr).toBe(125_000);
    expect(plan.remainingExemptionInr).toBe(0);
    expect(plan.estimatedTaxSavedInr).toBe(Math.round(125_000 * 0.125));
    // Regular fund should be prioritized first
    expect(plan.candidates[0]?.holdingId).toBe(2);
    expect(plan.candidates[0]?.recommendedSellInr).toBe(500_000);
    // Remaining 25k gain taken from HDFC Flexi Cap at 20% gain ratio => 125k sell
    expect(plan.candidates[1]?.recommendedSellInr).toBe(125_000);
    expect(plan.consolidationFindings.some((f) => f.type === "regular_plan")).toBe(true);
  });

  it("flags folio sprawl and duplicate categories when holding 8+ Indian equity funds", () => {
    const holdings: IntelligenceHolding[] = Array.from({ length: 8 }, (_, idx) => ({
      id: idx + 1,
      instrument: idx < 2 ? `Fund ${idx + 1} Flexi Cap Direct` : `Equity Fund ${idx + 1}`,
      assetClass: "equity",
      currentValue: "100000",
      taxTreatment: "equity_ltcg",
      currency: "INR",
      country: "IN",
    }));

    const plan = computeLtcgHarvestingPlan(holdings);
    expect(plan.missingCostBasisEquityCount).toBe(8);
    expect(plan.consolidationFindings.some((f) => f.type === "folio_sprawl")).toBe(true);
    expect(plan.consolidationFindings.some((f) => f.type === "category_overlap")).toBe(true);
  });
});

describe("computeCrossBorderGuardrails", () => {
  it("flags US estate tax above $60K while excluding Irish UCITS ETFs", () => {
    const holdings: IntelligenceHolding[] = [
      {
        id: 1,
        instrument: "Vanguard S&P 500 ETF (VOO)",
        ticker: "VOO",
        assetClass: "international",
        currentValue: String(70_000 * 85), // $70K US-situs
        currency: "USD",
        country: "US",
        accountType: "offshore",
      },
      {
        id: 2,
        instrument: "Vanguard FTSE All-World UCITS (VWRA)",
        ticker: "VWRA.L",
        assetClass: "international",
        currentValue: String(120_000 * 85), // $120K Irish UCITS
        currency: "USD",
        country: "IE",
        accountType: "offshore",
      },
      {
        id: 3,
        instrument: "ICICI Resident MF",
        assetClass: "equity",
        currentValue: "500000",
        currency: "INR",
        country: "IN",
        accountType: "resident",
      },
    ];

    const report = computeCrossBorderGuardrails({
      residencyStatus: "nri",
      residenceCountry: "HK",
      holdings,
      inrRates: SAMPLE_RATES,
    });

    expect(report.usEstateTax.exposedValueUsd).toBe(70_000);
    expect(report.usEstateTax.exceedsThreshold).toBe(true);
    expect(report.guardrails.some((g) => g.id === "us-estate-tax" && g.severity === "critical")).toBe(
      true,
    );
    expect(report.guardrails.some((g) => g.id === "fema-redesignate")).toBe(true);
    expect(report.guardrails.some((g) => g.id === "rnor-window")).toBe(true);
  });
});

describe("computeRebalanceOrders & generateActionChecklist", () => {
  it("conserves newCashInr in buy_only mode with zero sells and reduces max drift", () => {
    const buyOnly = computeRebalanceOrders({
      actualByClass: { equity: 800_000, debt: 200_000 },
      targetPctByClass: { equity: 60, debt: 40 },
      newCashInr: 200_000,
      mode: "buy_only",
      driftThresholdPct: 5,
    });

    expect(buyOnly.needsRebalance).toBe(true);
    expect(buyOnly.totalTrimInr).toBe(0);
    expect(buyOnly.totalBuyInr).toBe(200_000);
    expect(buyOnly.maxDriftAfterPct).toBeLessThan(buyOnly.maxDriftBeforePct);

    const full = computeRebalanceOrders({
      actualByClass: { equity: 800_000, debt: 200_000 },
      targetPctByClass: { equity: 60, debt: 40 },
      newCashInr: 0,
      mode: "full",
      driftThresholdPct: 5,
    });
    expect(full.totalBuyInr).toBe(200_000);
    expect(full.totalTrimInr).toBe(200_000);
    expect(full.maxDriftAfterPct).toBe(0);
  });

  it("generates deterministic prioritized action checklist items", () => {
    const ltcgPlan = computeLtcgHarvestingPlan([
      {
        id: 1,
        instrument: "Nifty 50 Direct",
        assetClass: "equity",
        currentValue: "500000",
        investedAmount: "350000",
        taxTreatment: "equity_ltcg",
      },
    ]);
    const guardrails = computeCrossBorderGuardrails({
      residencyStatus: "nri",
      residenceCountry: "HK",
      holdings: [
        {
          id: 2,
          instrument: "QQQ ETF",
          ticker: "QQQ",
          assetClass: "international",
          currentValue: String(80_000 * 85),
          currency: "USD",
          country: "US",
          accountType: "offshore",
        },
      ],
      inrRates: SAMPLE_RATES,
    });

    const checklist = generateActionChecklist({
      ltcgPlan,
      guardrails,
      rebalance: null,
      emergencyMonths: 3.5,
    });

    expect(checklist.map((c) => c.itemKey)).toContain("us-estate-tax-critical");
    expect(checklist.map((c) => c.itemKey)).toContain("ltcg-harvest-annual");
    expect(checklist.map((c) => c.itemKey)).toContain("top-up-emergency-fund");
  });
});
