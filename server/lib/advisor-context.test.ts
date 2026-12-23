import { describe, expect, it } from "vitest";
import { buildAdvisorFinancialContext, buildAdvisorSystemPrompt } from "./advisor-context";

describe("advisor-context", () => {
  it("includes residency, currency exposure, cost basis, fee drag, LTCG, US estate tax, and retirement destinations", () => {
    const context = buildAdvisorFinancialContext({
      profile: {
        age: 40,
        profession: "Product Lead",
        familyStatus: "married_with_children",
        dependents: 2,
        residencyStatus: "nri",
        residenceCountry: "HK",
        displayCurrency: "USD",
      },
      financial: {
        monthlyIncome: "850000",
        monthlyExpenses: "340000",
        emergencyFund: "3400000",
        totalAssets: "45000000",
        totalLiabilities: "0",
        inflationScenario: "moderate",
        planningHorizon: 25,
      },
      goals: [
        {
          name: "Retirement",
          category: "retirement",
          targetAmount: "150000000",
          currentAmount: "45000000",
          timelineYears: 12,
          monthlyContribution: "300000",
          expectedReturn: "10",
        },
      ],
      holdings: [
        {
          id: 1,
          assetClass: "equity",
          instrument: "SBI Bluechip Regular Growth",
          currentValue: "1000000",
          investedAmount: "800000",
          monthlySip: "25000",
          expectedReturn: "12",
          taxTreatment: "equity_ltcg",
          currency: "INR",
          country: "IN",
          accountType: "resident",
          terPercent: "1.65",
        },
        {
          id: 2,
          assetClass: "international",
          assetClassLabel: "US Index ETFs",
          instrument: "Vanguard S&P 500 ETF (VOO)",
          ticker: "VOO",
          currentValue: String(80_000 * 85),
          investedAmount: String(60_000 * 85),
          monthlySip: "170000",
          expectedReturn: "9",
          taxTreatment: "debt_ltcg",
          currency: "USD",
          country: "US",
          accountType: "offshore",
          terPercent: "0.03",
        },
      ],
      retirement: {
        retirementAge: 52,
        lifeExpectancy: 90,
        carveOutReserves: [
          {
            id: "med",
            name: "Medical",
            category: "medical",
            amountInr: 5_000_000,
            inflateToRetirement: true,
            inflationRatePct: 10,
          },
        ],
        contributionPlan: {
          inrDepreciationPct: 3.5,
          existingInrReturnPct: 11,
          existingForeignReturnPct: 8.5,
          streams: [],
        },
        destinationScenarios: [
          {
            id: "thailand",
            name: "Thailand (Bangkok)",
            countryCode: "TH",
            currency: "THB",
            housingMode: "renting",
            monthlyLivingBudget: 95000,
            monthlyRentBudget: 40000,
            localInflationPct: 2.5,
            effectiveTaxRatePct: 5,
            portfolioYieldPct: 4.5,
            capitalGrowthPct: 4.5,
            monthlyOtherIncome: 0,
          },
        ],
      },
      inrRates: { INR: 1, USD: 85, THB: 2.5 },
    });

    expect(context).toContain("Non-Resident Indian (NRI)");
    expect(context).toContain("Preferred Display Currency: USD");
    expect(context).toContain("Exposure & Repatriability:");
    expect(context).toContain("Cost Basis & Unrealized P&L");
    expect(context).toContain("Fee Drag: Weighted TER");
    expect(context).toContain("India LTCG & Folio Hygiene");
    expect(context).toContain("US Index ETFs");
    expect(context).toContain("US-situs exposure $80,000");
    expect(context).toContain("Thailand (Bangkok) (TH/THB, renting");
    expect(context).toContain("INR depreciation assumption 3.5%/yr");

    const prompt = buildAdvisorSystemPrompt({
      displayCurrency: "USD",
      residencyStatus: "nri",
      residenceCountry: "HK",
      financialContext: context,
    });
    expect(prompt).toContain("residency=NRI (HK)");
    expect(prompt).toContain("quote primary numbers in USD");
    expect(prompt).toContain("Irish-domiciled UCITS");
  });
});
