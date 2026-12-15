export type IntelligenceHolding = {
  id: number;
  instrument: string;
  assetClass: string;
  currentValue: string | number;
  investedAmount?: string | number | null;
  monthlySip?: string | number | null;
  expectedReturn?: string | number | null;
  taxTreatment?: string | null;
  currency?: string | null;
  country?: string | null;
  accountType?: string | null;
  platform?: string | null;
  terPercent?: string | number | null;
  ticker?: string | null;
};

export type LtcgHarvestCandidate = {
  holdingId: number;
  instrument: string;
  platform: string | null;
  currentValueInr: number;
  investedAmountInr: number;
  unrealizedGainInr: number;
  gainRatio: number;
  recommendedSellInr: number;
  estimatedTaxSavedInr: number;
  isRegularOrHighFee: boolean;
  terPercent: number | null;
};

export type FolioConsolidationFinding = {
  id: string;
  type: "regular_plan" | "high_ter" | "folio_sprawl" | "category_overlap";
  title: string;
  description: string;
  affectedInstruments: string[];
  potentialAnnualSavingsInr: number;
};

export type LtcgHarvestingPlan = {
  annualExemptionLimitInr: number;
  ltcgTaxRatePct: number;
  totalEligibleGainInr: number;
  recommendedHarvestGainInr: number;
  remainingExemptionInr: number;
  estimatedTaxSavedInr: number;
  totalSellAndRebuyInr: number;
  missingCostBasisEquityCount: number;
  candidates: LtcgHarvestCandidate[];
  consolidationFindings: FolioConsolidationFinding[];
};

export type GuardrailSeverity = "critical" | "warning" | "info" | "ok";

export type CrossBorderGuardrail = {
  id: string;
  title: string;
  severity: GuardrailSeverity;
  summary: string;
  actionHint: string;
  affectedHoldings: string[];
  metricLabel?: string;
};

export type CrossBorderReport = {
  residencyStatus: string;
  residenceCountry: string;
  usEstateTax: {
    thresholdUsd: number;
    exposedValueInr: number;
    exposedValueUsd: number;
    exceedsThreshold: boolean;
    approachingThreshold: boolean;
    exposedHoldings: Array<{ id: number; instrument: string; ticker: string | null; valueUsd: number }>;
  };
  repatriability: {
    repatriableInr: number;
    repatriablePct: number;
    indiaDomesticInr: number;
    indiaDomesticPct: number;
    lockedPensionInr: number;
    residentAccountHoldingsCount: number;
    nroValueUsd: number;
  };
  guardrails: CrossBorderGuardrail[];
};

export type RebalanceMode = "buy_only" | "full";

export type RebalanceOrderRow = {
  assetClass: string;
  currentValueInr: number;
  currentPct: number;
  targetPct: number;
  afterValueInr: number;
  afterPct: number;
  driftBeforePct: number;
  driftAfterPct: number;
  action: "buy" | "trim" | "hold";
  orderAmountInr: number;
};

export type RebalancePlan = {
  mode: RebalanceMode;
  newCashInr: number;
  driftThresholdPct: number;
  totalCurrentInr: number;
  totalAfterInr: number;
  totalBuyInr: number;
  totalTrimInr: number;
  maxDriftBeforePct: number;
  maxDriftAfterPct: number;
  needsRebalance: boolean;
  rows: RebalanceOrderRow[];
};

export type ChecklistCategory = "tax" | "nri" | "rebalance" | "fees" | "general";

export type SmartChecklistItem = {
  itemKey: string;
  title: string;
  description: string;
  category: ChecklistCategory;
  priority: "high" | "medium" | "low";
  ctaLabel: string;
  ctaPath: string;
};

export const LTCG_ANNUAL_EXEMPTION_INR = 125_000;
export const LTCG_TAX_RATE = 0.125;
export const US_ESTATE_TAX_THRESHOLD_USD = 60_000;

const UCITS_PATTERN = /\b(ucits|vwra|cspx|iwda|vuaa|vuag|eimi|swda|swrd|aggu|iglo|spyl|vusd)\b/i;

const CATEGORY_OVERLAP_KEYWORDS: Array<{ key: string; label: string }> = [
  { key: "flexi cap", label: "Flexi-Cap" },
  { key: "mid cap", label: "Mid-Cap" },
  { key: "midcap", label: "Mid-Cap" },
  { key: "small cap", label: "Small-Cap" },
  { key: "smallcap", label: "Small-Cap" },
  { key: "large cap", label: "Large-Cap" },
  { key: "bluechip", label: "Large-Cap" },
  { key: "nifty 50", label: "Nifty 50 Index" },
  { key: "elss", label: "ELSS Tax Saver" },
];

export function computeLtcgHarvestingPlan(
  holdings: IntelligenceHolding[],
): LtcgHarvestingPlan {
  const indianEquities = holdings.filter((h) => {
    const ccy = (h.currency ?? "INR").toUpperCase();
    const ctry = (h.country ?? "IN").toUpperCase();
    return (
      h.taxTreatment === "equity_ltcg" ||
      (h.assetClass === "equity" && (ctry === "IN" || ccy === "INR"))
    );
  });

  let missingCostBasisEquityCount = 0;

  type RawCandidate = {
    holding: IntelligenceHolding;
    currentValueInr: number;
    investedAmountInr: number;
    unrealizedGainInr: number;
    gainRatio: number;
    isRegularOrHighFee: boolean;
    terPct: number | null;
  };

  const eligibleRaw: RawCandidate[] = [];
  const regularFunds: IntelligenceHolding[] = [];
  const highTerFunds: IntelligenceHolding[] = [];

  for (const h of indianEquities) {
    const currentValueInr = Math.max(0, Number(h.currentValue) || 0);
    if (currentValueInr <= 0) continue;

    const terRaw =
      h.terPercent !== null && h.terPercent !== undefined && h.terPercent !== ""
        ? Number(h.terPercent)
        : null;
    const terPct = terRaw !== null && Number.isFinite(terRaw) ? Math.max(0, terRaw) : null;

    const isRegularName = /\bregular\b/i.test(h.instrument);
    const isHighTer = terPct !== null && terPct >= 1.0;

    if (isRegularName) regularFunds.push(h);
    if (isHighTer) highTerFunds.push(h);

    const invested =
      h.investedAmount !== null && h.investedAmount !== undefined && h.investedAmount !== ""
        ? Number(h.investedAmount)
        : NaN;

    if (!Number.isFinite(invested) || invested <= 0) {
      missingCostBasisEquityCount++;
      continue;
    }

    const unrealizedGainInr = currentValueInr - invested;
    if (unrealizedGainInr <= 0) continue;

    eligibleRaw.push({
      holding: h,
      currentValueInr,
      investedAmountInr: invested,
      unrealizedGainInr,
      gainRatio: unrealizedGainInr / currentValueInr,
      isRegularOrHighFee: isRegularName || isHighTer,
      terPct,
    });
  }

  // Prioritize Regular/High-TER exits first so tax-free harvest simultaneously cleans fees
  eligibleRaw.sort((a, b) => {
    if (a.isRegularOrHighFee !== b.isRegularOrHighFee) {
      return a.isRegularOrHighFee ? -1 : 1;
    }
    return b.unrealizedGainInr - a.unrealizedGainInr;
  });

  let remaining = LTCG_ANNUAL_EXEMPTION_INR;
  let recommendedHarvestGainInr = 0;
  let totalSellAndRebuyInr = 0;
  const candidates: LtcgHarvestCandidate[] = [];

  for (const item of eligibleRaw) {
    const harvestableGain = remaining > 0 ? Math.min(remaining, item.unrealizedGainInr) : 0;
    const sellAmount =
      harvestableGain > 0 && item.gainRatio > 0
        ? Math.min(item.currentValueInr, Math.round(harvestableGain / item.gainRatio))
        : 0;
    const taxSaved = Math.round(harvestableGain * LTCG_TAX_RATE);

    if (harvestableGain > 0) {
      remaining = Math.max(0, remaining - harvestableGain);
      recommendedHarvestGainInr += harvestableGain;
      totalSellAndRebuyInr += sellAmount;
    }

    candidates.push({
      holdingId: item.holding.id,
      instrument: item.holding.instrument,
      platform: item.holding.platform?.trim() || null,
      currentValueInr: Math.round(item.currentValueInr),
      investedAmountInr: Math.round(item.investedAmountInr),
      unrealizedGainInr: Math.round(item.unrealizedGainInr),
      gainRatio: Math.round(item.gainRatio * 1000) / 10,
      recommendedSellInr: sellAmount,
      estimatedTaxSavedInr: taxSaved,
      isRegularOrHighFee: item.isRegularOrHighFee,
      terPercent: item.terPct,
    });
  }

  const totalEligibleGainInr = Math.round(
    eligibleRaw.reduce((sum, x) => sum + x.unrealizedGainInr, 0),
  );
  const roundedRecommendedGain = Math.round(recommendedHarvestGainInr);
  const estimatedTaxSavedInr = Math.round(roundedRecommendedGain * LTCG_TAX_RATE);

  const consolidationFindings: FolioConsolidationFinding[] = [];

  if (regularFunds.length > 0) {
    const valSum = regularFunds.reduce((s, h) => s + (Number(h.currentValue) || 0), 0);
    consolidationFindings.push({
      id: "cons-regular",
      type: "regular_plan",
      title: `${regularFunds.length} Regular-Plan Mutual Fund(s) Detected`,
      description:
        "Switching Regular plans to Direct plans (via MFCentral/Kuvera) typically saves 0.6%–1.0% annually. Pair switches with your ₹1.25L/yr LTCG exemption to avoid exit tax.",
      affectedInstruments: regularFunds.map((h) => h.instrument),
      potentialAnnualSavingsInr: Math.round(valSum * 0.008),
    });
  }

  const highTerOnly = highTerFunds.filter((h) => !/\bregular\b/i.test(h.instrument));
  if (highTerOnly.length > 0) {
    const savings = highTerOnly.reduce((s, h) => {
      const val = Number(h.currentValue) || 0;
      const ter = Number(h.terPercent ?? 0);
      return s + val * Math.max(0, (ter - 0.15) / 100);
    }, 0);
    consolidationFindings.push({
      id: "cons-high-ter",
      type: "high_ter",
      title: `${highTerOnly.length} High-Fee Equity Holding(s) (TER ≥ 1.0%)`,
      description:
        "Consider consolidating high-expense active funds into low-cost index or Direct funds where they fail to beat their benchmark.",
      affectedInstruments: highTerOnly.map((h) => h.instrument),
      potentialAnnualSavingsInr: Math.round(savings),
    });
  }

  if (indianEquities.length >= 8) {
    consolidationFindings.push({
      id: "cons-sprawl",
      type: "folio_sprawl",
      title: `Folio Sprawl (${indianEquities.length} Indian Equity Positions)`,
      description:
        "Holding 8+ Indian equity funds often creates index-hugging overlap while complicating tax harvesting and nominee tracking. Aim for 3–5 core Direct funds.",
      affectedInstruments: indianEquities.slice(0, 8).map((h) => h.instrument),
      potentialAnnualSavingsInr: 0,
    });
  }

  // Duplicate category overlap detection
  const categoryBuckets = new Map<string, string[]>();
  for (const h of indianEquities) {
    const lower = h.instrument.toLowerCase();
    for (const kw of CATEGORY_OVERLAP_KEYWORDS) {
      if (lower.includes(kw.key)) {
        const list = categoryBuckets.get(kw.label) ?? [];
        if (!list.includes(h.instrument)) {
          list.push(h.instrument);
          categoryBuckets.set(kw.label, list);
        }
        break;
      }
    }
  }
  for (const [label, list] of categoryBuckets.entries()) {
    if (list.length >= 2) {
      consolidationFindings.push({
        id: `cons-overlap-${label.toLowerCase().replace(/[^a-z0-9]/g, "")}`,
        type: "category_overlap",
        title: `Duplicate ${label} Funds (${list.length})`,
        description: `Multiple ${label} funds hold overlapping large/mid baskets. Merge into your lowest-TER Direct winner during LTCG harvesting.`,
        affectedInstruments: list,
        potentialAnnualSavingsInr: 0,
      });
    }
  }

  return {
    annualExemptionLimitInr: LTCG_ANNUAL_EXEMPTION_INR,
    ltcgTaxRatePct: LTCG_TAX_RATE * 100,
    totalEligibleGainInr,
    recommendedHarvestGainInr: roundedRecommendedGain,
    remainingExemptionInr: Math.max(0, LTCG_ANNUAL_EXEMPTION_INR - roundedRecommendedGain),
    estimatedTaxSavedInr,
    totalSellAndRebuyInr: Math.round(totalSellAndRebuyInr),
    missingCostBasisEquityCount,
    candidates,
    consolidationFindings,
  };
}

export function isUsSitusHolding(h: IntelligenceHolding): boolean {
  const ctry = (h.country ?? "IN").toUpperCase();
  const ccy = (h.currency ?? "INR").toUpperCase();
  const text = `${h.instrument} ${h.ticker ?? ""}`;
  if (UCITS_PATTERN.test(text) || ctry === "IE") {
    return false;
  }
  if (ctry === "US") return true;
  if (ccy === "USD" && ctry !== "IN") return true;
  return false;
}

export function computeCrossBorderGuardrails(opts: {
  residencyStatus: string;
  residenceCountry: string;
  holdings: IntelligenceHolding[];
  inrRates: Record<string, number>;
}): CrossBorderReport {
  const status = (opts.residencyStatus || "resident").toLowerCase();
  const residenceCountry = (opts.residenceCountry || "IN").toUpperCase();
  const usdRate = opts.inrRates.USD && opts.inrRates.USD > 0 ? opts.inrRates.USD : 85;

  let exposedValueInr = 0;
  const exposedHoldings: CrossBorderReport["usEstateTax"]["exposedHoldings"] = [];

  let totalValueInr = 0;
  let repatriableInr = 0;
  let indiaDomesticInr = 0;
  let lockedPensionInr = 0;
  let residentAccountHoldingsCount = 0;
  let nroValueInr = 0;
  let trackedCostBasisInr = 0;
  let highTerCount = 0;

  for (const h of opts.holdings) {
    const val = Math.max(0, Number(h.currentValue) || 0);
    if (val <= 0) continue;
    totalValueInr += val;

    if (isUsSitusHolding(h)) {
      exposedValueInr += val;
      exposedHoldings.push({
        id: h.id,
        instrument: h.instrument,
        ticker: h.ticker ?? null,
        valueUsd: Math.round(val / usdRate),
      });
    }

    const acct = (h.accountType ?? "resident").toLowerCase();
    if (acct === "nre" || acct === "offshore") {
      repatriableInr += val;
    } else if (acct === "pension") {
      lockedPensionInr += val;
    } else {
      indiaDomesticInr += val;
      if (acct === "resident") residentAccountHoldingsCount++;
      if (acct === "nro") nroValueInr += val;
    }

    const inv = h.investedAmount != null && h.investedAmount !== "" ? Number(h.investedAmount) : 0;
    if (Number.isFinite(inv) && inv > 0) trackedCostBasisInr += val;

    const ter = h.terPercent != null && h.terPercent !== "" ? Number(h.terPercent) : 0;
    if (Number.isFinite(ter) && ter >= 1.0) highTerCount++;
  }

  const exposedValueUsd = Math.round(exposedValueInr / usdRate);
  const exceedsThreshold = exposedValueUsd > US_ESTATE_TAX_THRESHOLD_USD;
  const approachingThreshold = !exceedsThreshold && exposedValueUsd >= 45_000;

  const guardrails: CrossBorderGuardrail[] = [];

  // 1. US Estate Tax Situs Alert (for non-US residents/citizens)
  if (residenceCountry !== "US") {
    if (exceedsThreshold) {
      guardrails.push({
        id: "us-estate-tax",
        title: "US Estate Tax Exposure Exceeds $60,000 Exemption",
        severity: "critical",
        summary: `You hold ~$${exposedValueUsd.toLocaleString("en-US")} in US-domiciled securities. Non-resident aliens face up to 40% US estate tax above $60,000 upon death.`,
        actionHint:
          "Gradually prefer Ireland-domiciled UCITS ETFs (e.g., VWRA, CSPX, IWDA via LSE/IBKR) which avoid US estate situs tax for non-US investors.",
        affectedHoldings: exposedHoldings.map((e) => e.instrument),
        metricLabel: `$${exposedValueUsd.toLocaleString("en-US")} / $60,000 limit`,
      });
    } else if (approachingThreshold) {
      guardrails.push({
        id: "us-estate-tax",
        title: "Approaching $60,000 US Estate Tax Threshold",
        severity: "warning",
        summary: `Your US-domiciled holdings (~$${exposedValueUsd.toLocaleString("en-US")}) are nearing the $60,000 NRA estate tax threshold.`,
        actionHint:
          "Route incremental USD ETF contributions into Ireland-domiciled UCITS accumulating ETFs (e.g., CSPX / VWRA).",
        affectedHoldings: exposedHoldings.map((e) => e.instrument),
        metricLabel: `$${exposedValueUsd.toLocaleString("en-US")} / $60,000 limit`,
      });
    } else {
      guardrails.push({
        id: "us-estate-tax",
        title: "US Estate Tax Situs Within Safe Limit",
        severity: "ok",
        summary:
          exposedValueUsd > 0
            ? `Direct US-situs exposure is ~$${exposedValueUsd.toLocaleString("en-US")}, safely under the $60,000 NRA exemption.`
            : "Zero direct US-situs ETF/stock estate tax exposure detected.",
        actionHint: "Keep non-US global allocations in Ireland-domiciled UCITS ETFs as portfolio scales.",
        affectedHoldings: exposedHoldings.map((e) => e.instrument),
        metricLabel: `$${exposedValueUsd.toLocaleString("en-US")} / $60,000 limit`,
      });
    }
  }

  // 2. FEMA Resident Account & NRE/NRO Check
  const isNriLike = status === "nri" || status === "oci";
  if (isNriLike && residentAccountHoldingsCount > 0) {
    guardrails.push({
      id: "fema-redesignate",
      title: `FEMA Compliance: ${residentAccountHoldingsCount} Indian Holding(s) Tagged Resident`,
      severity: "warning",
      summary:
        "Under FEMA, NRIs cannot continue holding regular Resident savings/demat accounts once residency changes to Non-Resident.",
      actionHint:
        "Submit NRI status change to CAMS/KFintech/broker to convert Resident folios/demat into NRO (existing assets) and open NRE-PIS/Non-PINS for fresh repatriable inflows.",
      affectedHoldings: opts.holdings
        .filter((h) => (h.accountType ?? "resident").toLowerCase() === "resident")
        .slice(0, 6)
        .map((h) => h.instrument),
      metricLabel: `${residentAccountHoldingsCount} resident-tagged`,
    });
  } else {
    guardrails.push({
      id: "fema-repatriability",
      title: "Account Wrapper & Repatriability Split",
      severity: "info",
      summary:
        totalValueInr > 0
          ? `${Math.round((repatriableInr / totalValueInr) * 100)}% freely repatriable (NRE + Offshore), ${Math.round((indiaDomesticInr / totalValueInr) * 100)}% India Domestic/NRO.`
          : "Tag each holding with NRE, NRO, Resident, Offshore, or Pension wrapper for FEMA & repatriation visibility.",
      actionHint:
        "Prefer NRE or offshore wrappers for future savings if retirement location is flexible.",
      affectedHoldings: [],
    });
  }

  // 3. NRO $1M Annual Repatriation Ceiling
  const nroValueUsd = Math.round(nroValueInr / usdRate);
  if (nroValueUsd > 1_000_000) {
    guardrails.push({
      id: "nro-1m-limit",
      title: "NRO Corpus Exceeds $1M/FY Repatriation Limit",
      severity: "info",
      summary: `NRO-tagged holdings (~$${nroValueUsd.toLocaleString("en-US")}) exceed the RBI $1,000,000 per financial year outward remittance cap.`,
      actionHint:
        "Stagger multi-year transfers via Form 15CA/15CB with CA certification if relocating capital abroad.",
      affectedHoldings: [],
      metricLabel: `$${nroValueUsd.toLocaleString("en-US")} NRO`,
    });
  }

  // 4. RNOR Return-to-India Playbook
  if (status === "nri" || status === "rnor" || status === "oci") {
    guardrails.push({
      id: "rnor-window",
      title:
        status === "rnor"
          ? "Active RNOR Tax Window Checklist"
          : "Return-to-India RNOR Tax Window Playbook",
      severity: status === "rnor" ? "warning" : "info",
      summary:
        "Returning NRIs qualify for up to 2–3 FYs of RNOR status (if NRI in 9/10 prior FYs or <729 days in prior 7 FYs), during which foreign capital gains & interest remain exempt from Indian tax.",
      actionHint:
        "Before becoming ROR: (1) Realize & re-buy appreciated offshore ETFs to step up cost basis tax-free in India, (2) Convert US-situs ETFs to Irish UCITS, (3) Lock NRE/FCNR deposit maturity within the RNOR window.",
      affectedHoldings: [],
    });
  }

  // 5. Cost Basis & High-TER Hygiene
  const trackedPct = totalValueInr > 0 ? Math.round((trackedCostBasisInr / totalValueInr) * 100) : 100;
  if (totalValueInr > 0 && (trackedPct < 60 || highTerCount > 0)) {
    guardrails.push({
      id: "portfolio-hygiene",
      title: "Cost-Basis Coverage & Expense Ratio Audit",
      severity: highTerCount > 0 ? "warning" : "info",
      summary: `Cost basis tracked on ${trackedPct}% of portfolio; ${highTerCount} holding(s) have TER ≥ 1.0%.`,
      actionHint:
        "Add missing invested amounts on Holdings (or import IBKR/MFCentral CSV) so LTCG harvesting and step-up planning stay exact.",
      affectedHoldings: opts.holdings
        .filter((h) => Number(h.terPercent ?? 0) >= 1.0)
        .map((h) => h.instrument),
    });
  }

  return {
    residencyStatus: status,
    residenceCountry,
    usEstateTax: {
      thresholdUsd: US_ESTATE_TAX_THRESHOLD_USD,
      exposedValueInr: Math.round(exposedValueInr),
      exposedValueUsd,
      exceedsThreshold,
      approachingThreshold,
      exposedHoldings,
    },
    repatriability: {
      repatriableInr: Math.round(repatriableInr),
      repatriablePct: totalValueInr > 0 ? Math.round((repatriableInr / totalValueInr) * 1000) / 10 : 0,
      indiaDomesticInr: Math.round(indiaDomesticInr),
      indiaDomesticPct:
        totalValueInr > 0 ? Math.round((indiaDomesticInr / totalValueInr) * 1000) / 10 : 0,
      lockedPensionInr: Math.round(lockedPensionInr),
      residentAccountHoldingsCount,
      nroValueUsd,
    },
    guardrails,
  };
}

export function computeRebalanceOrders(opts: {
  actualByClass: Record<string, number>;
  targetPctByClass: Record<string, number>;
  newCashInr: number;
  mode: RebalanceMode;
  driftThresholdPct?: number;
}): RebalancePlan {
  const safeNewCash = Math.max(0, opts.newCashInr || 0);
  const threshold = Math.max(0, opts.driftThresholdPct ?? 5);

  const allClasses = Array.from(
    new Set([...Object.keys(opts.actualByClass), ...Object.keys(opts.targetPctByClass)]),
  );

  const rawTargetSum = allClasses.reduce(
    (s, cls) => s + Math.max(0, opts.targetPctByClass[cls] ?? 0),
    0,
  );

  const normalizedTargets: Record<string, number> = {};
  for (const cls of allClasses) {
    const raw = Math.max(0, opts.targetPctByClass[cls] ?? 0);
    normalizedTargets[cls] = rawTargetSum > 0 ? (raw / rawTargetSum) * 100 : 0;
  }

  const totalCurrentInr = allClasses.reduce(
    (s, cls) => s + Math.max(0, opts.actualByClass[cls] ?? 0),
    0,
  );
  const totalAfterInr = totalCurrentInr + safeNewCash;

  const rawBuyOrders: Record<string, number> = {};
  const rawTrimOrders: Record<string, number> = {};

  if (opts.mode === "buy_only") {
    const deficits: Record<string, number> = {};
    let totalDeficit = 0;
    for (const cls of allClasses) {
      const currentVal = Math.max(0, opts.actualByClass[cls] ?? 0);
      const targetVal = (totalAfterInr * (normalizedTargets[cls] ?? 0)) / 100;
      const deficit = Math.max(0, targetVal - currentVal);
      deficits[cls] = deficit;
      totalDeficit += deficit;
    }

    let allocated = 0;
    allClasses.forEach((cls, idx) => {
      rawTrimOrders[cls] = 0;
      if (safeNewCash <= 0) {
        rawBuyOrders[cls] = 0;
        return;
      }
      const weight =
        totalDeficit > 0
          ? (deficits[cls] ?? 0) / totalDeficit
          : (normalizedTargets[cls] ?? 0) / 100;
      const isLast = idx === allClasses.length - 1;
      const amt = isLast
        ? Math.max(0, Math.round(safeNewCash - allocated))
        : Math.round(safeNewCash * weight);
      allocated += amt;
      rawBuyOrders[cls] = amt;
    });
  } else {
    for (const cls of allClasses) {
      const currentVal = Math.max(0, opts.actualByClass[cls] ?? 0);
      const targetVal = (totalAfterInr * (normalizedTargets[cls] ?? 0)) / 100;
      const delta = targetVal - currentVal;
      if (delta >= 0) {
        rawBuyOrders[cls] = Math.round(delta);
        rawTrimOrders[cls] = 0;
      } else {
        rawBuyOrders[cls] = 0;
        rawTrimOrders[cls] = Math.round(Math.abs(delta));
      }
    }
  }

  let maxDriftBeforePct = 0;
  let maxDriftAfterPct = 0;
  let totalBuyInr = 0;
  let totalTrimInr = 0;

  const rows: RebalanceOrderRow[] = allClasses
    .map((cls) => {
      const currentVal = Math.max(0, opts.actualByClass[cls] ?? 0);
      const targetPct = Math.round((normalizedTargets[cls] ?? 0) * 10) / 10;
      const currentPct =
        totalCurrentInr > 0 ? Math.round((currentVal / totalCurrentInr) * 1000) / 10 : 0;

      const buyAmt = rawBuyOrders[cls] ?? 0;
      const trimAmt = rawTrimOrders[cls] ?? 0;
      const afterVal = Math.max(0, currentVal + buyAmt - trimAmt);
      const afterPct = totalAfterInr > 0 ? Math.round((afterVal / totalAfterInr) * 1000) / 10 : 0;

      const driftBeforePct = Math.round((currentPct - targetPct) * 10) / 10;
      const driftAfterPct = Math.round((afterPct - targetPct) * 10) / 10;

      maxDriftBeforePct = Math.max(maxDriftBeforePct, Math.abs(driftBeforePct));
      maxDriftAfterPct = Math.max(maxDriftAfterPct, Math.abs(driftAfterPct));

      let action: "buy" | "trim" | "hold" = "hold";
      let orderAmountInr = 0;

      if (opts.mode === "buy_only") {
        if (buyAmt >= 100) {
          action = "buy";
          orderAmountInr = buyAmt;
        }
      } else {
        if (buyAmt >= 100 && Math.abs(driftBeforePct) >= threshold) {
          action = "buy";
          orderAmountInr = buyAmt;
        } else if (trimAmt >= 100 && Math.abs(driftBeforePct) >= threshold) {
          action = "trim";
          orderAmountInr = trimAmt;
        } else if (safeNewCash > 0 && buyAmt >= 100) {
          action = "buy";
          orderAmountInr = buyAmt;
        }
      }

      if (action === "buy") totalBuyInr += orderAmountInr;
      if (action === "trim") totalTrimInr += orderAmountInr;

      return {
        assetClass: cls,
        currentValueInr: Math.round(currentVal),
        currentPct,
        targetPct,
        afterValueInr: Math.round(afterVal),
        afterPct,
        driftBeforePct,
        driftAfterPct,
        action,
        orderAmountInr,
      };
    })
    .filter((r) => r.currentValueInr > 0 || r.targetPct > 0 || r.orderAmountInr > 0)
    .sort((a, b) => b.orderAmountInr - a.orderAmountInr);

  return {
    mode: opts.mode,
    newCashInr: Math.round(safeNewCash),
    driftThresholdPct: threshold,
    totalCurrentInr: Math.round(totalCurrentInr),
    totalAfterInr: Math.round(totalAfterInr),
    totalBuyInr: Math.round(totalBuyInr),
    totalTrimInr: Math.round(totalTrimInr),
    maxDriftBeforePct: Math.round(maxDriftBeforePct * 10) / 10,
    maxDriftAfterPct: Math.round(maxDriftAfterPct * 10) / 10,
    needsRebalance: maxDriftBeforePct >= threshold,
    rows,
  };
}

export function generateActionChecklist(opts: {
  ltcgPlan: LtcgHarvestingPlan;
  guardrails: CrossBorderReport;
  rebalance: RebalancePlan | null;
  emergencyMonths?: number | null;
}): SmartChecklistItem[] {
  const items: SmartChecklistItem[] = [];

  if (opts.guardrails.usEstateTax.exceedsThreshold) {
    items.push({
      itemKey: "us-estate-tax-critical",
      title: `Mitigate US Estate Tax Risk ($${opts.guardrails.usEstateTax.exposedValueUsd.toLocaleString("en-US")} > $60K)`,
      description:
        "Shift incremental or maturing US-situs ETF positions into Ireland-domiciled UCITS ETFs (VWRA/CSPX) to avoid 40% NRA estate tax.",
      category: "nri",
      priority: "high",
      ctaLabel: "Review NRI Guardrails",
      ctaPath: "/action-hub?tab=nri",
    });
  } else if (opts.guardrails.usEstateTax.approachingThreshold) {
    items.push({
      itemKey: "us-estate-tax-warn",
      title: "Switch new USD ETF inflows to Irish UCITS before $60K cap",
      description: `Direct US-situs holdings are ~$${opts.guardrails.usEstateTax.exposedValueUsd.toLocaleString("en-US")}. Keep below $60,000 threshold.`,
      category: "nri",
      priority: "medium",
      ctaLabel: "Review NRI Guardrails",
      ctaPath: "/action-hub?tab=nri",
    });
  }

  if (opts.ltcgPlan.recommendedHarvestGainInr >= 10_000) {
    items.push({
      itemKey: "ltcg-harvest-annual",
      title: `Harvest ₹${opts.ltcgPlan.recommendedHarvestGainInr.toLocaleString("en-IN")} tax-free Indian equity LTCG`,
      description: `Book up to ₹1.25L long-term gains tax-free this FY (~₹${opts.ltcgPlan.estimatedTaxSavedInr.toLocaleString("en-IN")} tax saved) and step up cost basis.`,
      category: "tax",
      priority: "high",
      ctaLabel: "Open Harvesting Plan",
      ctaPath: "/action-hub?tab=ltcg",
    });
  }

  const regularFinding = opts.ltcgPlan.consolidationFindings.find((f) => f.type === "regular_plan");
  if (regularFinding) {
    items.push({
      itemKey: "switch-regular-to-direct",
      title: regularFinding.title,
      description: regularFinding.description,
      category: "fees",
      priority: "high",
      ctaLabel: "See Consolidation",
      ctaPath: "/action-hub?tab=ltcg",
    });
  }

  const sprawlFinding = opts.ltcgPlan.consolidationFindings.find((f) => f.type === "folio_sprawl");
  if (sprawlFinding) {
    items.push({
      itemKey: "consolidate-folios",
      title: sprawlFinding.title,
      description: sprawlFinding.description,
      category: "fees",
      priority: "medium",
      ctaLabel: "Plan Consolidation",
      ctaPath: "/action-hub?tab=ltcg",
    });
  }

  const femaAlert = opts.guardrails.guardrails.find((g) => g.id === "fema-redesignate");
  if (femaAlert) {
    items.push({
      itemKey: "fema-redesignate-accounts",
      title: femaAlert.title,
      description: femaAlert.actionHint,
      category: "nri",
      priority: "high",
      ctaLabel: "Check FEMA Status",
      ctaPath: "/action-hub?tab=nri",
    });
  }

  if (opts.rebalance && opts.rebalance.needsRebalance) {
    items.push({
      itemKey: "rebalance-drift",
      title: `Rebalance portfolio drift (max ${opts.rebalance.maxDriftBeforePct}% off target)`,
      description:
        "One or more asset classes drifted past your threshold. Direct new cash into underweight classes first.",
      category: "rebalance",
      priority: "medium",
      ctaLabel: "Compute Buy Orders",
      ctaPath: "/action-hub?tab=rebalance",
    });
  }

  if (opts.ltcgPlan.missingCostBasisEquityCount > 0) {
    items.push({
      itemKey: "fill-missing-cost-basis",
      title: `Add invested cost basis for ${opts.ltcgPlan.missingCostBasisEquityCount} equity holding(s)`,
      description:
        "Cost basis unlocks exact LTCG harvest calculations and unrealized P&L tracking.",
      category: "general",
      priority: "low",
      ctaLabel: "Update Holdings",
      ctaPath: "/assets",
    });
  }

  if (opts.emergencyMonths !== null && opts.emergencyMonths !== undefined && opts.emergencyMonths < 6) {
    items.push({
      itemKey: "top-up-emergency-fund",
      title: `Build emergency fund to 6 months (currently ${opts.emergencyMonths.toFixed(1)} mo)`,
      description: "Keep 6 months of core expenses liquid before illiquid commitments.",
      category: "general",
      priority: "medium",
      ctaLabel: "Update Financial Profile",
      ctaPath: "/financial-profile",
    });
  }

  return items;
}
