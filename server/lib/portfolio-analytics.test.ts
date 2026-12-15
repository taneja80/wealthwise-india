import { describe, it, expect } from "vitest";
import { computePortfolioAnalytics } from "./portfolio-analytics";

describe("computePortfolioAnalytics", () => {
  it("computes unrealized P&L and partial cost basis coverage accurately", () => {
    const analytics = computePortfolioAnalytics([
      {
        id: 1,
        instrument: "India Direct MF",
        currentValue: "1500000",
        investedAmount: "1000000",
        expectedReturn: "12",
        currency: "INR",
        country: "IN",
        platform: "MFCentral",
        accountType: "resident",
        terPercent: "0.60",
      },
      {
        id: 2,
        instrument: "SWRD ETF",
        currentValue: "500000",
        investedAmount: null, // No cost basis entered for this holding
        expectedReturn: "8.5",
        currency: "USD",
        country: "IE",
        platform: "IBKR",
        accountType: "offshore",
        terPercent: "0.12",
      },
    ]);

    expect(analytics.summary.totalValueInr).toBe(2_000_000);
    expect(analytics.summary.trackedValueInr).toBe(1_500_000);
    expect(analytics.summary.totalInvestedInr).toBe(1_000_000);
    expect(analytics.summary.costBasisCoveragePct).toBe(75);
    expect(analytics.summary.unrealizedGainInr).toBe(500_000);
    expect(analytics.summary.unrealizedGainPct).toBe(50);
  });

  it("breaks down currency, country, platform, and repatriability exposure", () => {
    const analytics = computePortfolioAnalytics([
      {
        id: 1,
        instrument: "NRE Mutual Fund",
        currentValue: "1000000",
        expectedReturn: "12",
        currency: "INR",
        country: "IN",
        platform: "Kuvera",
        accountType: "nre",
        terPercent: "0.50",
      },
      {
        id: 2,
        instrument: "NRO Debt",
        currentValue: "500000",
        expectedReturn: "7",
        currency: "INR",
        country: "IN",
        platform: "HDFC",
        accountType: "nro",
        terPercent: null,
      },
      {
        id: 3,
        instrument: "IBKR Global ETF",
        currentValue: "2000000",
        expectedReturn: "8.5",
        currency: "USD",
        country: "IE",
        platform: "IBKR",
        accountType: "offshore",
        terPercent: "0.12",
      },
      {
        id: 4,
        instrument: "MPF DIS",
        currentValue: "1500000",
        expectedReturn: "7",
        currency: "HKD",
        country: "HK",
        platform: "Manulife",
        accountType: "pension",
        terPercent: "0.85",
      },
    ]);

    expect(analytics.foreignCurrencyPct).toBe(70); // (2M + 1.5M) / 5M
    expect(analytics.byCurrency.map((c) => c.currency)).toEqual(["USD", "INR", "HKD"]);
    expect(analytics.byCountry.map((c) => c.country)).toEqual(["IE", "IN", "HK"]);

    // Repatriable = NRE (1M) + Offshore (2M) = 3M (60%)
    expect(analytics.repatriability.repatriableInr).toBe(3_000_000);
    expect(analytics.repatriability.repatriablePct).toBe(60);
    expect(analytics.repatriability.indiaDomesticInr).toBe(500_000);
    expect(analytics.repatriability.indiaDomesticPct).toBe(10);
    expect(analytics.repatriability.lockedPensionInr).toBe(1_500_000);
    expect(analytics.repatriability.lockedPensionPct).toBe(30);
  });

  it("computes weighted TER, 10-year fee drag, and flags high-fee (>= 1%) holdings", () => {
    const analytics = computePortfolioAnalytics([
      {
        id: 10,
        instrument: "Retail High-Fee Fund",
        currentValue: "1000000",
        expectedReturn: "8.5",
        currency: "HKD",
        country: "HK",
        platform: "Retail Bank",
        accountType: "offshore",
        terPercent: "1.65",
      },
      {
        id: 11,
        instrument: "Low-Cost Index ETF",
        currentValue: "1000000",
        expectedReturn: "8.5",
        currency: "USD",
        country: "IE",
        platform: "IBKR",
        accountType: "offshore",
        terPercent: "0.15",
      },
    ]);

    // Weighted average of 1.65% and 0.15% over equal weights = 0.90%
    expect(analytics.fees.weightedTerPct).toBe(0.9);
    // Annual fee = 16,500 + 1,500 = 18,000
    expect(analytics.fees.annualFeeInr).toBe(18_000);
    // 10-year drag comes solely from excess 1.50% fee on ₹10L
    expect(analytics.fees.tenYearFeeDragInr).toBeGreaterThan(250_000);
    expect(analytics.fees.highFeeHoldings).toHaveLength(1);
    expect(analytics.fees.highFeeHoldings[0]?.id).toBe(10);
  });

  it("handles an empty portfolio gracefully", () => {
    const analytics = computePortfolioAnalytics([]);
    expect(analytics.summary.totalValueInr).toBe(0);
    expect(analytics.fees.weightedTerPct).toBeNull();
    expect(analytics.byCurrency).toEqual([]);
  });
});
