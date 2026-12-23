import { describe, expect, it } from "vitest";
import {
  ASSET_CLASS_PRESETS,
  SUPPORTED_CURRENCIES,
  findAssetClassPreset,
  normalizeBaseCurrency,
  resolveAssetClassLabel,
} from "./constants";
import {
  computeFinancialProfileTotalsInr,
  computeIndiaTaxableAnnualIncomeInr,
  hydrateLegacyFinancialProfileEntries,
  type FinancialProfileCurrencyEntries,
} from "./financial-profile";

const SAMPLE_RATES: Record<string, number> = {
  INR: 1,
  USD: 84,
  SGD: 63,
  HKD: 10.8,
  AED: 22.9,
  GBP: 106,
  EUR: 91,
  JPY: 0.56,
  CNY: 11.6,
  MYR: 19.5,
  AUD: 55.5,
  CAD: 62,
  CHF: 95,
  SAR: 22.3,
  THB: 2.4,
};

describe("constants: currencies, base normalization, and asset-class presets", () => {
  it("contains all 15 curated NRI currencies", () => {
    const codes = SUPPORTED_CURRENCIES.map((c) => c.code);
    expect(codes).toEqual([
      "INR",
      "USD",
      "SGD",
      "HKD",
      "AUD",
      "CAD",
      "EUR",
      "GBP",
      "JPY",
      "CNY",
      "AED",
      "MYR",
      "CHF",
      "SAR",
      "THB",
    ]);
  });

  it("normalizes legacy saved displayCurrency values cleanly to INR or USD", () => {
    expect(normalizeBaseCurrency(null)).toBe("INR");
    expect(normalizeBaseCurrency("")).toBe("INR");
    expect(normalizeBaseCurrency("INR")).toBe("INR");
    expect(normalizeBaseCurrency("inr")).toBe("INR");
    expect(normalizeBaseCurrency("USD")).toBe("USD");
    expect(normalizeBaseCurrency("HKD")).toBe("USD");
    expect(normalizeBaseCurrency("SGD")).toBe("USD");
    expect(normalizeBaseCurrency("AED")).toBe("USD");
    expect(normalizeBaseCurrency("INVALID")).toBe("INR");
  });

  it("exposes 11 NRI asset class presets and resolves custom labels cleanly", () => {
    expect(ASSET_CLASS_PRESETS).toHaveLength(11);
    expect(resolveAssetClassLabel("equity", null)).toBe("Indian Equity / Stocks / MFs");
    expect(resolveAssetClassLabel("international", "RSUs / ESOPs / Employer Stock")).toBe(
      "RSUs / ESOPs / Employer Stock",
    );
    expect(resolveAssetClassLabel("real_estate", "  Dubai Villa  ")).toBe("Dubai Villa");
    expect(findAssetClassPreset("debt", "Pension / EPF / 401k / MPF / CPF")?.id).toBe("pension");
    expect(findAssetClassPreset("equity", "Angel Syndicate")).toBeUndefined();
  });
});

describe("computeFinancialProfileTotalsInr", () => {
  it("converts mixed-currency items to canonical INR totals and rolls up asset buckets", () => {
    const entries: FinancialProfileCurrencyEntries = {
      version: 1,
      fxUpdatedAt: "2026-12-22T00:00:00.000Z",
      incomeItems: [
        { id: "i1", label: "US Salary", amount: 10000, currency: "USD" },
        { id: "i2", label: "India Rent", amount: 50000, currency: "INR" },
      ],
      expenseItems: [
        { id: "e1", label: "SG Living", amount: 4000, currency: "SGD" },
        { id: "e2", label: "Parents Support", amount: 30000, currency: "INR" },
      ],
      emergencyFundItems: [
        { id: "ef1", label: "HK Savings", amount: 100000, currency: "HKD" },
      ],
      liabilityItems: [
        { id: "l1", label: "India Home Loan", amount: 2500000, currency: "INR" },
      ],
      assetItems: [
        {
          id: "a1",
          assetClass: "equity",
          assetClassLabel: "Indian Equity / Stocks / MFs",
          amount: 1500000,
          currency: "INR",
        },
        {
          id: "a2",
          assetClass: "international",
          assetClassLabel: "RSUs / ESOPs / Employer Stock",
          amount: 20000,
          currency: "USD",
        },
        {
          id: "a3",
          assetClass: "debt",
          assetClassLabel: "Pension / EPF / 401k / MPF / CPF",
          amount: 10000,
          currency: "GBP",
        },
        {
          id: "a4",
          assetClass: "real_estate",
          assetClassLabel: "Dubai Apartment",
          amount: 500000,
          currency: "AED",
        },
        {
          id: "a5",
          assetClass: "gold",
          assetClassLabel: "Gold / Precious Metals / SGB",
          amount: 300000,
          currency: "INR",
        },
        {
          id: "a6",
          assetClass: "liquid",
          assetClassLabel: "Cash / Savings / Money Market",
          amount: 10000,
          currency: "EUR",
        },
      ],
    };

    const totals = computeFinancialProfileTotalsInr(entries, SAMPLE_RATES);
    expect(totals.monthlyIncome).toBe(10000 * 84 + 50000);
    expect(totals.monthlyExpenses).toBe(4000 * 63 + 30000);
    expect(totals.emergencyFund).toBe(100000 * 10.8);
    expect(totals.totalLiabilities).toBe(2500000);
    expect(totals.equityInvestments).toBe(1500000 + 20000 * 84);
    expect(totals.debtInvestments).toBe(10000 * 106);
    expect(totals.realEstate).toBe(500000 * 22.9);
    expect(totals.gold).toBe(300000);
    expect(totals.otherAssets).toBe(10000 * 91);
    expect(totals.totalAssets).toBe(
      totals.equityInvestments +
        totals.debtInvestments +
        totals.realEstate +
        totals.gold +
        totals.otherAssets,
    );
  });

  it("throws for non-zero amount in unsupported currency", () => {
    const entries: FinancialProfileCurrencyEntries = {
      version: 1,
      fxUpdatedAt: null,
      incomeItems: [{ id: "i1", label: "Salary", amount: 1000, currency: "ZZZ" }],
      expenseItems: [],
      emergencyFundItems: [],
      liabilityItems: [],
      assetItems: [],
    };
    expect(() => computeFinancialProfileTotalsInr(entries, SAMPLE_RATES)).toThrow(/ZZZ/);
  });
});

describe("hydrateLegacyFinancialProfileEntries", () => {
  it("hydrates legacy INR profile columns faithfully without dropping unallocated assets", () => {
    const entries = hydrateLegacyFinancialProfileEntries({
      monthlyIncome: "200000",
      monthlyExpenses: "90000",
      emergencyFund: "600000",
      totalAssets: "5500000",
      totalLiabilities: "1200000",
      equityInvestments: "2000000",
      debtInvestments: "1000000",
      realEstate: "2000000",
      gold: "200000",
      otherAssets: "0",
    });

    expect(entries.incomeItems).toEqual([
      { id: "inc-1", label: "Primary Income", amount: 200000, currency: "INR" },
    ]);
    expect(entries.expenseItems).toEqual([
      { id: "exp-1", label: "Monthly Living Expenses", amount: 90000, currency: "INR" },
    ]);
    expect(entries.emergencyFundItems[0].amount).toBe(600000);
    expect(entries.liabilityItems[0].amount).toBe(1200000);

    const recomputed = computeFinancialProfileTotalsInr(entries, SAMPLE_RATES);
    expect(recomputed.totalAssets).toBe(5500000);
    expect(recomputed.equityInvestments).toBe(2000000);
    expect(recomputed.debtInvestments).toBe(1000000);
    expect(recomputed.realEstate).toBe(2000000);
    expect(recomputed.gold).toBe(200000);
    expect(recomputed.otherAssets).toBe(300000);
  });
});

describe("computeIndiaTaxableAnnualIncomeInr", () => {
  const mixedProfile = {
    monthlyIncome: String(10000 * 84 + 50000),
    currencyEntries: {
      version: 1 as const,
      fxUpdatedAt: null,
      incomeItems: [
        { id: "i1", label: "US Salary", amount: 10000, currency: "USD" },
        { id: "i2", label: "India Rental", amount: 50000, currency: "INR" },
      ],
      expenseItems: [],
      emergencyFundItems: [],
      liabilityItems: [],
      assetItems: [],
    },
  };

  it("defaults NRI and OCI users to INR-denominated income items only", () => {
    const nri = computeIndiaTaxableAnnualIncomeInr(mixedProfile, "nri");
    expect(nri.source).toBe("india_inr_items");
    expect(nri.annualIncomeInr).toBe(600000);
    expect(nri.totalGlobalAnnualIncomeInr).toBe((10000 * 84 + 50000) * 12);

    const oci = computeIndiaTaxableAnnualIncomeInr(mixedProfile, "oci");
    expect(oci.source).toBe("india_inr_items");
    expect(oci.annualIncomeInr).toBe(600000);
  });

  it("defaults resident users to total profile income", () => {
    const resident = computeIndiaTaxableAnnualIncomeInr(mixedProfile, "resident");
    expect(resident.source).toBe("total_profile");
    expect(resident.annualIncomeInr).toBe((10000 * 84 + 50000) * 12);
  });
});
