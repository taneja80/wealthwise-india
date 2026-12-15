import { ACCOUNT_TYPE_LABELS, COUNTRY_LABELS } from "@contracts/constants";

export type AnalyticsHoldingInput = {
  id: number;
  instrument: string;
  currentValue: string | number;
  expectedReturn: string | number;
  currency?: string | null;
  investedAmount?: string | number | null;
  platform?: string | null;
  country?: string | null;
  accountType?: string | null;
  terPercent?: string | number | null;
};

const BENCHMARK_TER_PCT = 0.15;

export type PortfolioAnalytics = {
  summary: {
    totalValueInr: number;
    trackedValueInr: number;
    totalInvestedInr: number;
    costBasisCoveragePct: number;
    unrealizedGainInr: number;
    unrealizedGainPct: number;
  };
  foreignCurrencyPct: number;
  byCurrency: Array<{
    currency: string;
    valueInr: number;
    pct: number;
    count: number;
  }>;
  byCountry: Array<{
    country: string;
    label: string;
    valueInr: number;
    pct: number;
    count: number;
  }>;
  byPlatform: Array<{
    platform: string;
    valueInr: number;
    pct: number;
    count: number;
    weightedTerPct: number | null;
  }>;
  byAccountType: Array<{
    accountType: string;
    label: string;
    valueInr: number;
    pct: number;
    count: number;
  }>;
  repatriability: {
    repatriableInr: number;
    repatriablePct: number;
    indiaDomesticInr: number;
    indiaDomesticPct: number;
    lockedPensionInr: number;
    lockedPensionPct: number;
  };
  fees: {
    benchmarkTerPct: number;
    trackedFeeValueInr: number;
    weightedTerPct: number | null;
    annualFeeInr: number;
    tenYearFeeDragInr: number;
    highFeeHoldings: Array<{
      id: number;
      instrument: string;
      platform: string | null;
      currentValueInr: number;
      terPercent: number;
      annualFeeInr: number;
    }>;
  };
};

function roundPct(num: number): number {
  return Math.round(num * 10) / 10;
}

export function computePortfolioAnalytics(holdings: AnalyticsHoldingInput[]): PortfolioAnalytics {
  let totalValueInr = 0;
  let trackedValueInr = 0;
  let totalInvestedInr = 0;

  let trackedFeeValueInr = 0;
  let weightedTerSum = 0;
  let annualFeeExact = 0;
  let tenYearFeeDragExact = 0;

  let repatriableInr = 0;
  let indiaDomesticInr = 0;
  let lockedPensionInr = 0;
  let foreignValueInr = 0;

  const currencyMap = new Map<string, { valueInr: number; count: number }>();
  const countryMap = new Map<string, { valueInr: number; count: number }>();
  const platformMap = new Map<
    string,
    { valueInr: number; count: number; feeValueInr: number; feeWeightedSum: number }
  >();
  const accountTypeMap = new Map<string, { valueInr: number; count: number }>();

  const highFeeHoldings: PortfolioAnalytics["fees"]["highFeeHoldings"] = [];

  for (const h of holdings) {
    const valueInr = Math.max(0, Number(h.currentValue) || 0);
    const investedInr = h.investedAmount != null ? Number(h.investedAmount) : NaN;
    const expectedReturnPct = Number(h.expectedReturn) || 0;
    const currency = (h.currency || "INR").trim().toUpperCase();
    const country = (h.country || "IN").trim().toUpperCase();
    const accountType = (h.accountType || "resident").trim().toLowerCase();
    const platform = h.platform?.trim() || "Unspecified";
    const terPct =
      h.terPercent != null && h.terPercent !== "" && Number.isFinite(Number(h.terPercent))
        ? Math.max(0, Number(h.terPercent))
        : null;

    totalValueInr += valueInr;

    if (Number.isFinite(investedInr) && investedInr > 0) {
      trackedValueInr += valueInr;
      totalInvestedInr += investedInr;
    }

    if (currency !== "INR") {
      foreignValueInr += valueInr;
    }

    const ccyEntry = currencyMap.get(currency) ?? { valueInr: 0, count: 0 };
    ccyEntry.valueInr += valueInr;
    ccyEntry.count += 1;
    currencyMap.set(currency, ccyEntry);

    const countryEntry = countryMap.get(country) ?? { valueInr: 0, count: 0 };
    countryEntry.valueInr += valueInr;
    countryEntry.count += 1;
    countryMap.set(country, countryEntry);

    const platEntry = platformMap.get(platform) ?? {
      valueInr: 0,
      count: 0,
      feeValueInr: 0,
      feeWeightedSum: 0,
    };
    platEntry.valueInr += valueInr;
    platEntry.count += 1;

    if (terPct !== null && valueInr > 0) {
      trackedFeeValueInr += valueInr;
      weightedTerSum += valueInr * terPct;
      const annualFee = (valueInr * terPct) / 100;
      annualFeeExact += annualFee;

      platEntry.feeValueInr += valueInr;
      platEntry.feeWeightedSum += valueInr * terPct;

      if (terPct > BENCHMARK_TER_PCT) {
        const grossR = expectedReturnPct / 100;
        const excessFeeR = (terPct - BENCHMARK_TER_PCT) / 100;
        const lowFeeCompounded = valueInr * Math.pow(1 + grossR, 10);
        const actualCompounded = valueInr * Math.pow(1 + Math.max(-0.99, grossR - excessFeeR), 10);
        tenYearFeeDragExact += Math.max(0, lowFeeCompounded - actualCompounded);
      }

      if (terPct >= 1.0) {
        highFeeHoldings.push({
          id: h.id,
          instrument: h.instrument,
          platform: h.platform?.trim() || null,
          currentValueInr: Math.round(valueInr),
          terPercent: Math.round(terPct * 100) / 100,
          annualFeeInr: Math.round(annualFee),
        });
      }
    }
    platformMap.set(platform, platEntry);

    const acctEntry = accountTypeMap.get(accountType) ?? { valueInr: 0, count: 0 };
    acctEntry.valueInr += valueInr;
    acctEntry.count += 1;
    accountTypeMap.set(accountType, acctEntry);

    if (accountType === "nre" || accountType === "offshore") {
      repatriableInr += valueInr;
    } else if (accountType === "pension") {
      lockedPensionInr += valueInr;
    } else {
      indiaDomesticInr += valueInr;
    }
  }

  const pctOfTotal = (val: number) => (totalValueInr > 0 ? roundPct((val / totalValueInr) * 100) : 0);

  const byCurrency = Array.from(currencyMap.entries())
    .map(([currency, d]) => ({
      currency,
      valueInr: Math.round(d.valueInr),
      pct: pctOfTotal(d.valueInr),
      count: d.count,
    }))
    .sort((a, b) => b.valueInr - a.valueInr);

  const byCountry = Array.from(countryMap.entries())
    .map(([country, d]) => ({
      country,
      label: COUNTRY_LABELS[country] ?? country,
      valueInr: Math.round(d.valueInr),
      pct: pctOfTotal(d.valueInr),
      count: d.count,
    }))
    .sort((a, b) => b.valueInr - a.valueInr);

  const byPlatform = Array.from(platformMap.entries())
    .map(([platform, d]) => ({
      platform,
      valueInr: Math.round(d.valueInr),
      pct: pctOfTotal(d.valueInr),
      count: d.count,
      weightedTerPct:
        d.feeValueInr > 0 ? Math.round((d.feeWeightedSum / d.feeValueInr) * 100) / 100 : null,
    }))
    .sort((a, b) => b.valueInr - a.valueInr);

  const byAccountType = Array.from(accountTypeMap.entries())
    .map(([accountType, d]) => ({
      accountType,
      label: ACCOUNT_TYPE_LABELS[accountType] ?? accountType,
      valueInr: Math.round(d.valueInr),
      pct: pctOfTotal(d.valueInr),
      count: d.count,
    }))
    .sort((a, b) => b.valueInr - a.valueInr);

  highFeeHoldings.sort((a, b) => b.annualFeeInr - a.annualFeeInr);

  const unrealizedGainInr = trackedValueInr - totalInvestedInr;

  return {
    summary: {
      totalValueInr: Math.round(totalValueInr),
      trackedValueInr: Math.round(trackedValueInr),
      totalInvestedInr: Math.round(totalInvestedInr),
      costBasisCoveragePct: pctOfTotal(trackedValueInr),
      unrealizedGainInr: Math.round(unrealizedGainInr),
      unrealizedGainPct:
        totalInvestedInr > 0
          ? Math.round((unrealizedGainInr / totalInvestedInr) * 10000) / 100
          : 0,
    },
    foreignCurrencyPct: pctOfTotal(foreignValueInr),
    byCurrency,
    byCountry,
    byPlatform,
    byAccountType,
    repatriability: {
      repatriableInr: Math.round(repatriableInr),
      repatriablePct: pctOfTotal(repatriableInr),
      indiaDomesticInr: Math.round(indiaDomesticInr),
      indiaDomesticPct: pctOfTotal(indiaDomesticInr),
      lockedPensionInr: Math.round(lockedPensionInr),
      lockedPensionPct: pctOfTotal(lockedPensionInr),
    },
    fees: {
      benchmarkTerPct: BENCHMARK_TER_PCT,
      trackedFeeValueInr: Math.round(trackedFeeValueInr),
      weightedTerPct:
        trackedFeeValueInr > 0
          ? Math.round((weightedTerSum / trackedFeeValueInr) * 100) / 100
          : null,
      annualFeeInr: Math.round(annualFeeExact),
      tenYearFeeDragInr: Math.round(tenYearFeeDragExact),
      highFeeHoldings,
    },
  };
}
