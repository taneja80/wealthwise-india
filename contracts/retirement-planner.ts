export type ReserveCategory =
  | "medical"
  | "education"
  | "housing"
  | "relocation"
  | "legacy"
  | "other";

export type RetirementReserve = {
  id: string;
  name: string;
  category: ReserveCategory;
  amountInr: number;
  inflateToRetirement: boolean;
  inflationRatePct: number;
};

export type ContributionStream = {
  id: string;
  name: string;
  currency: string;
  monthlyAmount: number;
  annualStepUpPct: number;
  expectedReturnPct: number;
};

export type ContributionPlanConfig = {
  inrDepreciationPct: number;
  existingInrReturnPct: number;
  existingForeignReturnPct: number;
  streams: ContributionStream[];
};

export type RetirementDestination = {
  id: string;
  name: string;
  countryCode: string;
  currency: string;
  housingMode: "owned" | "renting";
  monthlyLivingBudget: number;
  monthlyRentBudget: number;
  localInflationPct: number;
  effectiveTaxRatePct: number;
  portfolioYieldPct: number;
  capitalGrowthPct: number;
  monthlyOtherIncome: number;
};

export type AccumulationYearPoint = {
  year: number;
  age: number;
  inrAssetsInr: number;
  foreignAssetsInr: number;
  totalCorpusInr: number;
  totalCorpusUsd: number;
};

export type StreamProjectionSummary = {
  id: string;
  name: string;
  currency: string;
  monthlyAmount: number;
  annualStepUpPct: number;
  expectedReturnPct: number;
  hardCurrencyCagrPct: number;
  contributedNative: number;
  contributedInr: number;
  projectedNative: number;
  projectedInr: number;
};

export type AccumulationResult = {
  yearsToRetirement: number;
  projectedCorpusAtRetirementInr: number;
  projectedCorpusAtRetirementUsd: number;
  inrShareAtRetirementPct: number;
  foreignShareAtRetirementPct: number;
  totalContributedInr: number;
  streamSummaries: StreamProjectionSummary[];
  yearlySeries: AccumulationYearPoint[];
};

export type ReserveOutcome = {
  id: string;
  name: string;
  category: ReserveCategory;
  amountTodayInr: number;
  amountAtRetirementInr: number;
  inflateToRetirement: boolean;
  inflationRatePct: number;
  shareOfCorpusPct: number;
};

export type BucketBreakdown = {
  totalProjectedInr: number;
  totalReservesAtRetirementInr: number;
  coreCorpusAtRetirementInr: number;
  reserveShortfallInr: number;
  reservesPct: number;
  corePct: number;
  reservesBreakdown: ReserveOutcome[];
};

export type DrawdownYearPoint = {
  yearIndex: number;
  age: number;
  startingNominalLocal: number;
  annualNetNeedLocal: number;
  netYieldLocal: number;
  principalDrawnLocal: number;
  endingNominalLocal: number;
  endingRealTodayLocal: number;
  endingRealTodayInr: number;
};

export type DestinationSimulationResult = {
  destination: RetirementDestination;
  fxAtRetirementInrPerLocal: number;
  startingCoreLocal: number;
  year1MonthlyGrossSpendLocal: number;
  year1NetAnnualNeedLocal: number;
  year1GrossWithdrawalLocal: number;
  initialSwrPct: number;
  yieldCoveragePct: number;
  depletedAge: number | null;
  yearsFunded: number;
  endingNominalLocal: number;
  endingRealTodayLocal: number;
  endingRealTodayInr: number;
  status: "thriving" | "sustainable" | "stretched";
  yearlySeries: DrawdownYearPoint[];
};

export type MultiLocationPlanInput = {
  currentAge: number;
  retirementAge: number;
  lifeExpectancy: number;
  existingInrAssetsInr: number;
  existingForeignAssetsInr: number;
  inrRates: Record<string, number>;
  contributionPlan: ContributionPlanConfig;
  reserves: RetirementReserve[];
  destinations: RetirementDestination[];
};

export type MultiLocationPlanResult = {
  accumulation: AccumulationResult;
  buckets: BucketBreakdown;
  twoYearCashRunwayInr: number;
  twoYearCashRunwayPct: number;
  longTermGrowthEngineInr: number;
  longTermGrowthEnginePct: number;
  destinations: DestinationSimulationResult[];
};

export type HoldingLike = {
  assetClass: string;
  currentValue: string | number;
  monthlySip?: string | number | null;
  expectedReturn: string | number;
  currency?: string | null;
  platform?: string | null;
  country?: string | null;
};

export const RETIREMENT_DESTINATION_PRESETS: Record<string, RetirementDestination> = {
  "india-metro": {
    id: "india-metro",
    name: "India (Metro)",
    countryCode: "IN",
    currency: "INR",
    housingMode: "owned",
    monthlyLivingBudget: 150000,
    monthlyRentBudget: 65000,
    localInflationPct: 6.0,
    effectiveTaxRatePct: 12.5,
    portfolioYieldPct: 3.5,
    capitalGrowthPct: 6.5,
    monthlyOtherIncome: 0,
  },
  "india-tier2": {
    id: "india-tier2",
    name: "India (Tier-2 / Coastal)",
    countryCode: "IN",
    currency: "INR",
    housingMode: "owned",
    monthlyLivingBudget: 95000,
    monthlyRentBudget: 35000,
    localInflationPct: 5.5,
    effectiveTaxRatePct: 10.0,
    portfolioYieldPct: 3.5,
    capitalGrowthPct: 6.5,
    monthlyOtherIncome: 0,
  },
  thailand: {
    id: "thailand",
    name: "Thailand (Bangkok / Chiang Mai)",
    countryCode: "TH",
    currency: "THB",
    housingMode: "renting",
    monthlyLivingBudget: 95000,
    monthlyRentBudget: 40000,
    localInflationPct: 2.5,
    effectiveTaxRatePct: 5.0,
    portfolioYieldPct: 4.5,
    capitalGrowthPct: 4.5,
    monthlyOtherIncome: 0,
  },
  uae: {
    id: "uae",
    name: "UAE (Dubai / Abu Dhabi)",
    countryCode: "AE",
    currency: "AED",
    housingMode: "renting",
    monthlyLivingBudget: 14000,
    monthlyRentBudget: 8500,
    localInflationPct: 2.5,
    effectiveTaxRatePct: 0.0,
    portfolioYieldPct: 4.5,
    capitalGrowthPct: 4.5,
    monthlyOtherIncome: 0,
  },
  singapore: {
    id: "singapore",
    name: "Singapore",
    countryCode: "SG",
    currency: "SGD",
    housingMode: "renting",
    monthlyLivingBudget: 4500,
    monthlyRentBudget: 3500,
    localInflationPct: 2.5,
    effectiveTaxRatePct: 5.0,
    portfolioYieldPct: 4.2,
    capitalGrowthPct: 4.5,
    monthlyOtherIncome: 0,
  },
  "hong-kong": {
    id: "hong-kong",
    name: "Hong Kong",
    countryCode: "HK",
    currency: "HKD",
    housingMode: "renting",
    monthlyLivingBudget: 24000,
    monthlyRentBudget: 20000,
    localInflationPct: 2.5,
    effectiveTaxRatePct: 5.0,
    portfolioYieldPct: 4.5,
    capitalGrowthPct: 4.5,
    monthlyOtherIncome: 0,
  },
  "europe-portugal": {
    id: "europe-portugal",
    name: "Europe (Portugal / Spain)",
    countryCode: "EU",
    currency: "EUR",
    housingMode: "renting",
    monthlyLivingBudget: 2600,
    monthlyRentBudget: 1400,
    localInflationPct: 2.5,
    effectiveTaxRatePct: 15.0,
    portfolioYieldPct: 4.0,
    capitalGrowthPct: 4.5,
    monthlyOtherIncome: 0,
  },
  uk: {
    id: "uk",
    name: "United Kingdom",
    countryCode: "GB",
    currency: "GBP",
    housingMode: "renting",
    monthlyLivingBudget: 2800,
    monthlyRentBudget: 1700,
    localInflationPct: 2.5,
    effectiveTaxRatePct: 15.0,
    portfolioYieldPct: 4.0,
    capitalGrowthPct: 4.5,
    monthlyOtherIncome: 0,
  },
  us: {
    id: "us",
    name: "United States",
    countryCode: "US",
    currency: "USD",
    housingMode: "renting",
    monthlyLivingBudget: 4500,
    monthlyRentBudget: 2400,
    localInflationPct: 2.8,
    effectiveTaxRatePct: 15.0,
    portfolioYieldPct: 4.0,
    capitalGrowthPct: 5.0,
    monthlyOtherIncome: 0,
  },
};

export const DEFAULT_RETIREMENT_RESERVES: RetirementReserve[] = [
  {
    id: "res-medical",
    name: "Medical & Long-Term Care",
    category: "medical",
    amountInr: 5000000,
    inflateToRetirement: true,
    inflationRatePct: 10,
  },
  {
    id: "res-milestones",
    name: "Family Milestones (Edu / Wedding)",
    category: "education",
    amountInr: 3000000,
    inflateToRetirement: true,
    inflationRatePct: 7,
  },
  {
    id: "res-relocation",
    name: "Relocation & Setup Buffer",
    category: "relocation",
    amountInr: 1500000,
    inflateToRetirement: true,
    inflationRatePct: 6,
  },
];

export function getDefaultDestinations(residenceCountry?: string | null): RetirementDestination[] {
  const country = (residenceCountry ?? "IN").toUpperCase();
  const thirdKeyMap: Record<string, string> = {
    HK: "hong-kong",
    AE: "uae",
    SG: "singapore",
    GB: "uk",
    US: "us",
    EU: "europe-portugal",
  };
  const thirdKey = thirdKeyMap[country] ?? "india-tier2";
  const keys = ["india-metro", "thailand", thirdKey];
  return keys.map((k) => ({ ...RETIREMENT_DESTINATION_PRESETS[k] }));
}

export function summarizeExistingHoldingsSplit(
  holdings: HoldingLike[],
  fallbackTotalAssetsInr: number,
): {
  existingInrAssetsInr: number;
  existingForeignAssetsInr: number;
  weightedInrReturnPct: number;
  weightedForeignReturnPct: number;
} {
  let inrVal = 0;
  let inrWeightedReturn = 0;
  let foreignVal = 0;
  let foreignWeightedReturn = 0;

  for (const h of holdings) {
    const val = Number(h.currentValue ?? 0);
    if (!Number.isFinite(val) || val <= 0) continue;
    const ret = Number(h.expectedReturn ?? 8);
    const safeRet = Number.isFinite(ret) ? ret : 8;
    const ccy = (h.currency ?? "INR").toUpperCase();
    const isForeign = ccy !== "INR" || h.assetClass === "international";

    if (isForeign) {
      foreignVal += val;
      foreignWeightedReturn += val * safeRet;
    } else {
      inrVal += val;
      inrWeightedReturn += val * safeRet;
    }
  }

  const totalFromHoldings = inrVal + foreignVal;
  if (totalFromHoldings <= 0) {
    return {
      existingInrAssetsInr: Math.max(fallbackTotalAssetsInr, 0),
      existingForeignAssetsInr: 0,
      weightedInrReturnPct: 10.5,
      weightedForeignReturnPct: 8.5,
    };
  }

  return {
    existingInrAssetsInr: Math.round(inrVal),
    existingForeignAssetsInr: Math.round(foreignVal),
    weightedInrReturnPct:
      inrVal > 0 ? Math.round((inrWeightedReturn / inrVal) * 10) / 10 : 10.5,
    weightedForeignReturnPct:
      foreignVal > 0 ? Math.round((foreignWeightedReturn / foreignVal) * 10) / 10 : 8.5,
  };
}

export function buildStreamsFromHoldings(
  holdings: HoldingLike[],
  inrRates: Record<string, number>,
): ContributionStream[] {
  const groups = new Map<
    string,
    {
      platform: string;
      currency: string;
      monthlyAmount: number;
      weightedReturnNumerator: number;
      weightSum: number;
    }
  >();

  for (const h of holdings) {
    const sipInr = Number(h.monthlySip ?? 0);
    if (!Number.isFinite(sipInr) || sipInr <= 0) continue;
    const ccy = (h.currency ?? "INR").toUpperCase();
    const platform = (h.platform?.trim() || "Portfolio").slice(0, 40);
    const key = `${platform}__${ccy}`;
    const inrPerUnit = ccy === "INR" ? 1 : inrRates[ccy] && inrRates[ccy] > 0 ? inrRates[ccy] : 1;
    const sipNative = ccy === "INR" ? sipInr : sipInr / inrPerUnit;
    const expRet = Number(h.expectedReturn ?? 10);
    const safeRet = Number.isFinite(expRet) ? expRet : 10;

    const cur = groups.get(key) ?? {
      platform,
      currency: ccy,
      monthlyAmount: 0,
      weightedReturnNumerator: 0,
      weightSum: 0,
    };
    cur.monthlyAmount += sipNative;
    cur.weightedReturnNumerator += sipInr * safeRet;
    cur.weightSum += sipInr;
    groups.set(key, cur);
  }

  const streams: ContributionStream[] = [];
  let idx = 1;
  for (const g of groups.values()) {
    streams.push({
      id: `stream-h-${idx++}`,
      name: `${g.platform} (${g.currency})`,
      currency: g.currency,
      monthlyAmount: Math.round(g.monthlyAmount),
      annualStepUpPct: 5,
      expectedReturnPct:
        g.weightSum > 0 ? Math.round((g.weightedReturnNumerator / g.weightSum) * 10) / 10 : 10,
    });
  }
  return streams;
}

/**
 * Project INR per 1 unit of `currency` `yearsFromNow` years ahead given annual INR depreciation.
 */
export function projectInrPerUnit(
  currency: string,
  yearsFromNow: number,
  inrRates: Record<string, number>,
  inrDepreciationPct: number,
): number {
  const code = (currency || "INR").toUpperCase();
  if (code === "INR") return 1;
  const baseRate = inrRates[code];
  const safeBase = baseRate && baseRate > 0 && Number.isFinite(baseRate) ? baseRate : 1;
  const safeYears = Math.max(yearsFromNow, 0);
  const dep = Math.max(inrDepreciationPct, -20) / 100;
  return safeBase * Math.pow(1 + dep, safeYears);
}

/**
 * Convert an INR nominal CAGR into hard-currency equivalent CAGR after INR depreciation.
 * Non-INR currencies return their nominal return unchanged.
 */
export function computeHardCurrencyCagr(
  nominalReturnPct: number,
  inrDepreciationPct: number,
  currency: string,
): number {
  const code = (currency || "INR").toUpperCase();
  if (code !== "INR") return Math.round(nominalReturnPct * 10) / 10;
  const r = nominalReturnPct / 100;
  const d = inrDepreciationPct / 100;
  if (1 + d <= 0) return Math.round(nominalReturnPct * 10) / 10;
  return Math.round((((1 + r) / (1 + d) - 1) * 100) * 10) / 10;
}

export function projectAccumulation(opts: {
  currentAge: number;
  retirementAge: number;
  existingInrAssetsInr: number;
  existingForeignAssetsInr: number;
  inrRates: Record<string, number>;
  contributionPlan: ContributionPlanConfig;
}): AccumulationResult {
  const yearsToRetirement = Math.max(Math.round(opts.retirementAge - opts.currentAge), 0);
  const dep = opts.contributionPlan.inrDepreciationPct;
  const usdTodayRate = projectInrPerUnit("USD", 0, opts.inrRates, dep);
  const safeUsdTodayRate = usdTodayRate > 0 ? usdTodayRate : 83.5;

  let currentInrExisting = Math.max(opts.existingInrAssetsInr, 0);
  let currentForeignUsd = Math.max(opts.existingForeignAssetsInr, 0) / safeUsdTodayRate;

  const streamStates = opts.contributionPlan.streams.map((s) => ({
    stream: s,
    balanceNative: 0,
    contributedNative: 0,
    contributedInr: 0,
  }));

  const yearlySeries: AccumulationYearPoint[] = [];

  const pushYearPoint = (year: number) => {
    const usdRateAtYear = projectInrPerUnit("USD", year, opts.inrRates, dep);
    let inrBucket = currentInrExisting;
    let foreignBucket = currentForeignUsd * usdRateAtYear;

    for (const st of streamStates) {
      const ccy = (st.stream.currency || "INR").toUpperCase();
      const valInr = st.balanceNative * projectInrPerUnit(ccy, year, opts.inrRates, dep);
      if (ccy === "INR") {
        inrBucket += valInr;
      } else {
        foreignBucket += valInr;
      }
    }

    const totalInr = inrBucket + foreignBucket;
    const totalUsd = usdRateAtYear > 0 ? totalInr / usdRateAtYear : totalInr;
    yearlySeries.push({
      year,
      age: opts.currentAge + year,
      inrAssetsInr: Math.round(inrBucket),
      foreignAssetsInr: Math.round(foreignBucket),
      totalCorpusInr: Math.round(totalInr),
      totalCorpusUsd: Math.round(totalUsd),
    });
  };

  // Year 0 snapshot
  pushYearPoint(0);

  const inrRet = opts.contributionPlan.existingInrReturnPct / 100;
  const foreignRet = opts.contributionPlan.existingForeignReturnPct / 100;

  for (let y = 1; y <= yearsToRetirement; y++) {
    currentInrExisting *= 1 + inrRet;
    currentForeignUsd *= 1 + foreignRet;

    const fxYear = y;
    for (const st of streamStates) {
      const ccy = (st.stream.currency || "INR").toUpperCase();
      const stepUp = st.stream.annualStepUpPct / 100;
      const monthlyContrib = Math.max(st.stream.monthlyAmount, 0) * Math.pow(1 + stepUp, y - 1);
      const monthlyRate = st.stream.expectedReturnPct / 100 / 12;

      for (let m = 0; m < 12; m++) {
        st.balanceNative = (st.balanceNative + monthlyContrib) * (1 + monthlyRate);
      }
      const annualContribNative = monthlyContrib * 12;
      st.contributedNative += annualContribNative;
      st.contributedInr += annualContribNative * projectInrPerUnit(ccy, fxYear, opts.inrRates, dep);
    }

    pushYearPoint(y);
  }

  const finalPoint = yearlySeries[yearlySeries.length - 1];
  const projectedInr = finalPoint?.totalCorpusInr ?? 0;
  const projectedUsd = finalPoint?.totalCorpusUsd ?? 0;

  const totalContributedInr = Math.round(
    streamStates.reduce((sum, st) => sum + st.contributedInr, 0),
  );

  const streamSummaries: StreamProjectionSummary[] = streamStates.map((st) => {
    const ccy = (st.stream.currency || "INR").toUpperCase();
    const endFx = projectInrPerUnit(ccy, yearsToRetirement, opts.inrRates, dep);
    return {
      id: st.stream.id,
      name: st.stream.name,
      currency: ccy,
      monthlyAmount: st.stream.monthlyAmount,
      annualStepUpPct: st.stream.annualStepUpPct,
      expectedReturnPct: st.stream.expectedReturnPct,
      hardCurrencyCagrPct: computeHardCurrencyCagr(st.stream.expectedReturnPct, dep, ccy),
      contributedNative: Math.round(st.contributedNative),
      contributedInr: Math.round(st.contributedInr),
      projectedNative: Math.round(st.balanceNative),
      projectedInr: Math.round(st.balanceNative * endFx),
    };
  });

  const inrShare =
    projectedInr > 0 ? Math.round(((finalPoint?.inrAssetsInr ?? 0) / projectedInr) * 1000) / 10 : 0;
  const foreignShare =
    projectedInr > 0 ? Math.round(((finalPoint?.foreignAssetsInr ?? 0) / projectedInr) * 1000) / 10 : 0;

  return {
    yearsToRetirement,
    projectedCorpusAtRetirementInr: projectedInr,
    projectedCorpusAtRetirementUsd: projectedUsd,
    inrShareAtRetirementPct: inrShare,
    foreignShareAtRetirementPct: foreignShare,
    totalContributedInr,
    streamSummaries,
    yearlySeries,
  };
}

export function computeBuckets(
  projectedCorpusAtRetirementInr: number,
  reserves: RetirementReserve[],
  yearsToRetirement: number,
): BucketBreakdown {
  const safeProjected = Math.max(projectedCorpusAtRetirementInr, 0);
  const safeYears = Math.max(yearsToRetirement, 0);

  const reservesBreakdown: ReserveOutcome[] = reserves.map((r) => {
    const base = Math.max(r.amountInr, 0);
    const inflated = r.inflateToRetirement
      ? base * Math.pow(1 + Math.max(r.inflationRatePct, 0) / 100, safeYears)
      : base;
    const rounded = Math.round(inflated);
    return {
      id: r.id,
      name: r.name,
      category: r.category,
      amountTodayInr: Math.round(base),
      amountAtRetirementInr: rounded,
      inflateToRetirement: r.inflateToRetirement,
      inflationRatePct: r.inflationRatePct,
      shareOfCorpusPct:
        safeProjected > 0 ? Math.round((rounded / safeProjected) * 1000) / 10 : 0,
    };
  });

  const totalReserves = reservesBreakdown.reduce((s, r) => s + r.amountAtRetirementInr, 0);
  const coreCorpus = Math.max(safeProjected - totalReserves, 0);
  const shortfall = Math.max(totalReserves - safeProjected, 0);

  const reservesPct =
    safeProjected > 0 ? Math.min(100, Math.round((totalReserves / safeProjected) * 1000) / 10) : 0;
  const corePct = safeProjected > 0 ? Math.max(0, Math.round((coreCorpus / safeProjected) * 1000) / 10) : 0;

  return {
    totalProjectedInr: Math.round(safeProjected),
    totalReservesAtRetirementInr: Math.round(totalReserves),
    coreCorpusAtRetirementInr: Math.round(coreCorpus),
    reserveShortfallInr: Math.round(shortfall),
    reservesPct,
    corePct,
    reservesBreakdown,
  };
}

export function simulateDestinationDrawdown(opts: {
  destination: RetirementDestination;
  coreCorpusAtRetirementInr: number;
  currentAge: number;
  retirementAge: number;
  lifeExpectancy: number;
  inrRates: Record<string, number>;
  inrDepreciationPct: number;
}): DestinationSimulationResult {
  const dest = opts.destination;
  const ccy = (dest.currency || "INR").toUpperCase();
  const yearsToRetirement = Math.max(Math.round(opts.retirementAge - opts.currentAge), 0);
  const effectiveRetireAge = Math.max(opts.retirementAge, opts.currentAge);
  const yearsInRetirement = Math.max(Math.round(opts.lifeExpectancy - effectiveRetireAge), 1);

  const currentInrPerLocal = projectInrPerUnit(ccy, 0, opts.inrRates, opts.inrDepreciationPct);
  const fxAtRetirement = projectInrPerUnit(
    ccy,
    yearsToRetirement,
    opts.inrRates,
    opts.inrDepreciationPct,
  );
  const safeFxAtRetire = fxAtRetirement > 0 ? fxAtRetirement : 1;

  const startingCoreLocal = Math.max(opts.coreCorpusAtRetirementInr, 0) / safeFxAtRetire;
  const cpi = Math.max(dest.localInflationPct, 0) / 100;
  const tax = Math.min(Math.max(dest.effectiveTaxRatePct, 0), 60) / 100;
  const taxFactor = Math.max(1 - tax, 0.05);
  const yieldRate = Math.max(dest.portfolioYieldPct, 0) / 100;
  const growthRate = Math.max(dest.capitalGrowthPct, 0) / 100;

  const todayMonthlyBudget =
    Math.max(dest.monthlyLivingBudget, 0) +
    (dest.housingMode === "renting" ? Math.max(dest.monthlyRentBudget, 0) : 0);

  const year1MonthlyGrossSpendLocal =
    todayMonthlyBudget * Math.pow(1 + cpi, yearsToRetirement);
  const year1NetMonthlyNeed = Math.max(
    year1MonthlyGrossSpendLocal - Math.max(dest.monthlyOtherIncome, 0),
    0,
  );
  const year1NetAnnualNeedLocal = year1NetMonthlyNeed * 12;

  const year1NetYield = startingCoreLocal * yieldRate * taxFactor;
  const year1GrossWithdrawalLocal = year1NetAnnualNeedLocal / taxFactor;

  const initialSwrPct =
    startingCoreLocal > 0
      ? Math.round((year1GrossWithdrawalLocal / startingCoreLocal) * 1000) / 10
      : year1NetAnnualNeedLocal > 0
        ? 100
        : 0;

  const yieldCoveragePct =
    year1NetAnnualNeedLocal > 0
      ? Math.round((year1NetYield / year1NetAnnualNeedLocal) * 1000) / 10
      : 100;

  const yearlySeries: DrawdownYearPoint[] = [];
  let corpus = startingCoreLocal;
  let depletedAge: number | null = null;
  let yearsFunded = 0;

  for (let k = 1; k <= yearsInRetirement; k++) {
    const ageAtEnd = effectiveRetireAge + k;
    const annualNetNeedLocal = year1NetAnnualNeedLocal * Math.pow(1 + cpi, k - 1);
    const startingNominalLocal = corpus;

    if (startingNominalLocal <= 0) {
      if (depletedAge === null) depletedAge = ageAtEnd - 1;
      yearlySeries.push({
        yearIndex: k,
        age: ageAtEnd,
        startingNominalLocal: 0,
        annualNetNeedLocal: Math.round(annualNetNeedLocal),
        netYieldLocal: 0,
        principalDrawnLocal: 0,
        endingNominalLocal: 0,
        endingRealTodayLocal: 0,
        endingRealTodayInr: 0,
      });
      continue;
    }

    const netYieldLocal = startingNominalLocal * yieldRate * taxFactor;
    let principalDrawnLocal = 0;
    let nextCorpus: number;

    if (netYieldLocal >= annualNetNeedLocal) {
      const surplus = netYieldLocal - annualNetNeedLocal;
      nextCorpus = (startingNominalLocal + surplus) * (1 + growthRate);
    } else {
      const gapNet = annualNetNeedLocal - netYieldLocal;
      principalDrawnLocal = gapNet / taxFactor;
      const afterDraw = startingNominalLocal - principalDrawnLocal;
      if (afterDraw <= 0) {
        nextCorpus = 0;
        if (depletedAge === null) depletedAge = ageAtEnd;
      } else {
        nextCorpus = afterDraw * (1 + growthRate);
      }
    }

    if (nextCorpus > 0) {
      yearsFunded++;
    }

    const deflator = Math.pow(1 + cpi, yearsToRetirement + k);
    const endingRealTodayLocal = deflator > 0 ? nextCorpus / deflator : nextCorpus;
    const endingRealTodayInr = endingRealTodayLocal * currentInrPerLocal;

    yearlySeries.push({
      yearIndex: k,
      age: ageAtEnd,
      startingNominalLocal: Math.round(startingNominalLocal),
      annualNetNeedLocal: Math.round(annualNetNeedLocal),
      netYieldLocal: Math.round(netYieldLocal),
      principalDrawnLocal: Math.round(principalDrawnLocal),
      endingNominalLocal: Math.round(nextCorpus),
      endingRealTodayLocal: Math.round(endingRealTodayLocal),
      endingRealTodayInr: Math.round(endingRealTodayInr),
    });

    corpus = nextCorpus;
  }

  const lastPoint = yearlySeries[yearlySeries.length - 1];
  const endingRealTodayLocal = lastPoint?.endingRealTodayLocal ?? 0;
  const startingRealTodayLocal =
    startingCoreLocal / Math.pow(1 + cpi, yearsToRetirement);

  let status: "thriving" | "sustainable" | "stretched";
  if (depletedAge !== null || startingCoreLocal <= 0) {
    status = "stretched";
  } else if (initialSwrPct <= 4.0 && endingRealTodayLocal >= startingRealTodayLocal * 0.5) {
    status = "thriving";
  } else {
    status = "sustainable";
  }

  return {
    destination: dest,
    fxAtRetirementInrPerLocal: Math.round(safeFxAtRetire * 100) / 100,
    startingCoreLocal: Math.round(startingCoreLocal),
    year1MonthlyGrossSpendLocal: Math.round(year1MonthlyGrossSpendLocal),
    year1NetAnnualNeedLocal: Math.round(year1NetAnnualNeedLocal),
    year1GrossWithdrawalLocal: Math.round(year1GrossWithdrawalLocal),
    initialSwrPct,
    yieldCoveragePct,
    depletedAge,
    yearsFunded,
    endingNominalLocal: lastPoint?.endingNominalLocal ?? 0,
    endingRealTodayLocal,
    endingRealTodayInr: lastPoint?.endingRealTodayInr ?? 0,
    status,
    yearlySeries,
  };
}

export function runMultiLocationRetirementPlan(
  input: MultiLocationPlanInput,
): MultiLocationPlanResult {
  const accumulation = projectAccumulation({
    currentAge: input.currentAge,
    retirementAge: input.retirementAge,
    existingInrAssetsInr: input.existingInrAssetsInr,
    existingForeignAssetsInr: input.existingForeignAssetsInr,
    inrRates: input.inrRates,
    contributionPlan: input.contributionPlan,
  });

  const buckets = computeBuckets(
    accumulation.projectedCorpusAtRetirementInr,
    input.reserves,
    accumulation.yearsToRetirement,
  );

  const destinations = input.destinations.map((dest) =>
    simulateDestinationDrawdown({
      destination: dest,
      coreCorpusAtRetirementInr: buckets.coreCorpusAtRetirementInr,
      currentAge: input.currentAge,
      retirementAge: input.retirementAge,
      lifeExpectancy: input.lifeExpectancy,
      inrRates: input.inrRates,
      inrDepreciationPct: input.contributionPlan.inrDepreciationPct,
    }),
  );

  // Size 2-year cash runway from primary (first) destination's Year-1 net annual need
  const primary = destinations[0];
  const rawCashRunwayInr = primary
    ? primary.year1NetAnnualNeedLocal * 2 * primary.fxAtRetirementInrPerLocal
    : 0;
  const twoYearCashRunwayInr = Math.round(
    Math.min(rawCashRunwayInr, buckets.coreCorpusAtRetirementInr),
  );
  const longTermGrowthEngineInr = Math.max(
    buckets.coreCorpusAtRetirementInr - twoYearCashRunwayInr,
    0,
  );

  const totalProjected = buckets.totalProjectedInr;
  const twoYearCashRunwayPct =
    totalProjected > 0
      ? Math.round((twoYearCashRunwayInr / totalProjected) * 1000) / 10
      : 0;
  const longTermGrowthEnginePct =
    totalProjected > 0
      ? Math.round((longTermGrowthEngineInr / totalProjected) * 1000) / 10
      : 0;

  return {
    accumulation,
    buckets,
    twoYearCashRunwayInr,
    twoYearCashRunwayPct,
    longTermGrowthEngineInr,
    longTermGrowthEnginePct,
    destinations,
  };
}
