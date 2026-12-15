/**
 * Pure FY 2025–26 Indian tax helpers — no DB / router deps.
 * Used by tax-router and unit tests.
 */

export const OLD_REGIME_SLABS = [
  { limit: 250000, rate: 0 },
  { limit: 500000, rate: 0.05 },
  { limit: 1000000, rate: 0.2 },
  { limit: Infinity, rate: 0.3 },
];

/** Union Budget 2025 new-regime slabs */
export const NEW_REGIME_SLABS = [
  { limit: 400000, rate: 0 },
  { limit: 800000, rate: 0.05 },
  { limit: 1200000, rate: 0.1 },
  { limit: 1600000, rate: 0.15 },
  { limit: 2000000, rate: 0.2 },
  { limit: 2400000, rate: 0.25 },
  { limit: Infinity, rate: 0.3 },
];

export const NEW_REGIME_REBATE_LIMIT = 1_200_000;
export const OLD_REGIME_REBATE_LIMIT = 500_000;
export const OLD_STANDARD_DEDUCTION = 50_000;
export const NEW_STANDARD_DEDUCTION = 75_000;
export const SECTION_80C_LIMIT = 150_000;
export const SECTION_80CCD1B_LIMIT = 50_000;

export type TaxSlab = { limit: number; rate: number };

export type TaxProfileInput = {
  regime?: "old" | "new" | null;
  section80c?: string | number | null;
  section80dSelf?: string | number | null;
  section80dParents?: string | number | null;
  section80ccd1b?: string | number | null;
  section24b?: string | number | null;
  section80e?: string | number | null;
  section80g?: string | number | null;
  hraExemption?: string | number | null;
  ltaClaimed?: boolean | null;
  hasNps?: boolean | null;
  hasPpf?: boolean | null;
  hasEpf?: boolean | null;
  hasHealthInsurance?: boolean | null;
  parentsSeniorCitizen?: boolean | null;
};

export type TaxNextStep = {
  id: string;
  title: string;
  detail: string;
  priority: "high" | "medium" | "low";
  potentialSaving?: number;
  href?: string;
  ctaLabel?: string;
  apply?:
    | { type: "regime"; value: "old" | "new" }
    | { type: "fill80c"; value: number }
    | { type: "fillNps"; value: number };
};

function n(value: string | number | null | undefined): number {
  return Number(value ?? 0);
}

export function calculateSurchargeRate(taxableIncome: number, regime: "old" | "new"): number {
  if (taxableIncome > 50_000_000) return regime === "old" ? 0.37 : 0.25;
  if (taxableIncome > 20_000_000) return 0.25;
  if (taxableIncome > 10_000_000) return 0.15;
  if (taxableIncome > 5_000_000) return 0.1;
  return 0;
}

function computeBaseSlabTax(income: number, slabs: TaxSlab[]): number {
  let tax = 0;
  let remaining = income;
  let prevLimit = 0;
  for (const slab of slabs) {
    const taxableInSlab = Math.min(Math.max(remaining, 0), slab.limit - prevLimit);
    tax += taxableInSlab * slab.rate;
    remaining -= taxableInSlab;
    prevLimit = slab.limit;
    if (remaining <= 0) break;
  }
  return tax;
}

const SURCHARGE_THRESHOLDS = [50_000_000, 20_000_000, 10_000_000, 5_000_000] as const;

function applySurchargeWithMarginalRelief(
  income: number,
  slabs: TaxSlab[],
  regime: "old" | "new",
): number {
  const baseTax = computeBaseSlabTax(income, slabs);
  const rate = calculateSurchargeRate(income, regime);
  if (rate === 0) return baseTax;

  let taxWithSurcharge = baseTax * (1 + rate);
  for (const threshold of SURCHARGE_THRESHOLDS) {
    if (income > threshold) {
      const prevRate = calculateSurchargeRate(threshold, regime);
      const taxAtThreshold = computeBaseSlabTax(threshold, slabs) * (1 + prevRate);
      const maxTax = taxAtThreshold + (income - threshold);
      taxWithSurcharge = Math.min(taxWithSurcharge, maxTax);
      break;
    }
  }
  return taxWithSurcharge;
}

export function calculateTax(
  income: number,
  slabs: TaxSlab[],
  regime?: "old" | "new",
): number {
  const taxBeforeCess = regime
    ? applySurchargeWithMarginalRelief(income, slabs, regime)
    : computeBaseSlabTax(income, slabs);
  return taxBeforeCess * 1.04; // Health & Education Cess @ 4%
}

export function calculateOldRegimeDeductions(profile: TaxProfileInput): number {
  return (
    Math.min(n(profile.section80c), SECTION_80C_LIMIT) +
    Math.min(n(profile.section80dSelf), 25_000) +
    Math.min(n(profile.section80dParents), profile.parentsSeniorCitizen ? 50_000 : 25_000) +
    Math.min(n(profile.section80ccd1b), SECTION_80CCD1B_LIMIT) +
    Math.min(n(profile.section24b), 200_000) +
    n(profile.section80e) +
    n(profile.section80g) +
    n(profile.hraExemption) +
    (profile.ltaClaimed ? 25_000 : 0)
  );
}

export function calculateOldRegimeTaxableIncome(
  annualIncome: number,
  deductions: number,
  profile: TaxProfileInput,
): number {
  const npsEmployerDeduction = profile.hasNps ? Math.min(annualIncome * 0.1, 75_000) : 0;
  return Math.max(annualIncome - OLD_STANDARD_DEDUCTION - deductions - npsEmployerDeduction, 0);
}

export function calculateNewRegimeTaxableIncome(annualIncome: number): number {
  return Math.max(annualIncome - NEW_STANDARD_DEDUCTION, 0);
}

export function applyRebate(
  tax: number,
  taxableIncome: number,
  rebateLimit: number,
  marginalRelief = false,
): number {
  if (taxableIncome <= rebateLimit) return 0;
  if (marginalRelief) {
    const baseTax = tax / 1.04;
    const excessIncome = taxableIncome - rebateLimit;
    if (baseTax > excessIncome) {
      return excessIncome * 1.04;
    }
  }
  return tax;
}

export function getMarginalRate(taxableIncome: number, slabs: TaxSlab[]): number {
  for (const slab of slabs) {
    if (taxableIncome <= slab.limit) return slab.rate;
  }
  return slabs[slabs.length - 1].rate;
}

function buildNextSteps(args: {
  taxProfile: TaxProfileInput;
  unused80c: number;
  unusedNps: number;
  oldRegimeTax: number;
  newRegimeTax: number;
  oldRegimeTaxable: number;
  recommendedRegime: "old" | "new";
  savingsPotential: number;
}): TaxNextStep[] {
  const {
    taxProfile,
    unused80c,
    unusedNps,
    oldRegimeTax,
    newRegimeTax,
    oldRegimeTaxable,
    recommendedRegime,
    savingsPotential,
  } = args;

  const steps: TaxNextStep[] = [];
  const chosen = (taxProfile.regime ?? "old") as "old" | "new";

  if (chosen !== recommendedRegime && savingsPotential > 0) {
    steps.push({
      id: "switch-regime",
      title: `Switch to the ${recommendedRegime} regime`,
      detail: `Your saved choice is ${chosen}, but ${recommendedRegime} is lower by ₹${savingsPotential.toLocaleString("en-IN")} this year.`,
      priority: "high",
      potentialSaving: savingsPotential,
      ctaLabel: `Use ${recommendedRegime} regime`,
      apply: { type: "regime", value: recommendedRegime },
    });
  }

  if (unused80c > 0) {
    const marginalRate = getMarginalRate(oldRegimeTaxable, OLD_REGIME_SLABS);
    const potentialSaving = Math.round(unused80c * marginalRate * 1.04);
    if (potentialSaving > 0) {
      steps.push({
        id: "maximize-80c",
        title: "Fill remaining Section 80C",
        detail: `Invest ₹${unused80c.toLocaleString("en-IN")} more in ELSS, PPF, or similar to cut old-regime tax.`,
        priority: recommendedRegime === "old" ? "high" : "medium",
        potentialSaving,
        href: "/mf-search",
        ctaLabel: "Fill 80C limit",
        apply: { type: "fill80c", value: SECTION_80C_LIMIT },
      });
    }
  }

  if (!taxProfile.hasNps || unusedNps > 0) {
    const fill = unusedNps > 0 ? unusedNps : SECTION_80CCD1B_LIMIT;
    const marginalRate = getMarginalRate(oldRegimeTaxable, OLD_REGIME_SLABS);
    const potentialSaving = Math.round(fill * marginalRate * 1.04);
    steps.push({
      id: "start-nps",
      title: taxProfile.hasNps ? "Maximise NPS 80CCD(1B)" : "Start NPS for extra ₹50K deduction",
      detail: taxProfile.hasNps
        ? `You still have ₹${fill.toLocaleString("en-IN")} room under 80CCD(1B) on top of 80C.`
        : "NPS Tier-I gives an extra ₹50,000 deduction beyond the 80C limit.",
      priority: recommendedRegime === "old" ? "medium" : "low",
      potentialSaving: potentialSaving > 0 ? potentialSaving : undefined,
      ctaLabel: "Fill NPS deduction",
      apply: { type: "fillNps", value: SECTION_80CCD1B_LIMIT },
    });
  }

  if (!taxProfile.hasHealthInsurance) {
    steps.push({
      id: "health-insurance",
      title: "Add health insurance (80D)",
      detail: "Claim up to ₹25,000 for self/family — ₹50,000 if parents are senior citizens.",
      priority: "medium",
      ctaLabel: "Mark as insured",
    });
  } else if (n(taxProfile.section80dParents) === 0 && taxProfile.parentsSeniorCitizen) {
    steps.push({
      id: "parents-80d",
      title: "Claim parents’ senior-citizen 80D",
      detail: "You marked parents as senior citizens — enter premiums up to ₹50,000.",
      priority: "medium",
    });
  }

  if (oldRegimeTax > newRegimeTax) {
    steps.push({
      id: "regime-note-new",
      title: "New regime wins with current deductions",
      detail: "Unless you can max 80C / 80D / NPS / HRA, stay on new rates for lower liability.",
      priority: "low",
    });
  } else {
    steps.push({
      id: "regime-note-old",
      title: "Old regime still pays off",
      detail: "Keep maximising deductions — they are what keep old-regime tax lower.",
      priority: "low",
    });
  }

  steps.push({
    id: "ask-advisor",
    title: "Ask the Advisor about this plan",
    detail: "Get a plain-language check on regime choice and where to park unused 80C.",
    priority: "low",
    href: "/advisor",
    ctaLabel: "Open Advisor",
  });

  return steps;
}

/** Dual-regime comparison + actionable next steps (saved or draft profile). */
export function compareTaxRegimes(annualIncome: number, taxProfile: TaxProfileInput) {
  const deductions = calculateOldRegimeDeductions(taxProfile);

  const oldRegimeTaxable = calculateOldRegimeTaxableIncome(annualIncome, deductions, taxProfile);
  const oldRegimeTaxRaw = calculateTax(oldRegimeTaxable, OLD_REGIME_SLABS, "old");
  const oldRegimeTax = applyRebate(oldRegimeTaxRaw, oldRegimeTaxable, OLD_REGIME_REBATE_LIMIT, false);

  const newRegimeTaxable = calculateNewRegimeTaxableIncome(annualIncome);
  const newRegimeTaxRaw = calculateTax(newRegimeTaxable, NEW_REGIME_SLABS, "new");
  const newRegimeTax = applyRebate(newRegimeTaxRaw, newRegimeTaxable, NEW_REGIME_REBATE_LIMIT, true);

  const oldRegimeEffectiveRate = annualIncome > 0 ? (oldRegimeTax / annualIncome) * 100 : 0;
  const newRegimeEffectiveRate = annualIncome > 0 ? (newRegimeTax / annualIncome) * 100 : 0;

  const unused80c = Math.max(SECTION_80C_LIMIT - n(taxProfile.section80c), 0);
  const unusedNps = Math.max(SECTION_80CCD1B_LIMIT - n(taxProfile.section80ccd1b), 0);
  const savingsPotential = Math.round(Math.abs(oldRegimeTax - newRegimeTax));
  const recommendedRegime = (oldRegimeTax <= newRegimeTax ? "old" : "new") as "old" | "new";
  const chosenRegime = (taxProfile.regime ?? "old") as "old" | "new";

  const suggestions: string[] = [];
  if (unused80c > 0) {
    const marginalRate = getMarginalRate(oldRegimeTaxable, OLD_REGIME_SLABS);
    const potentialSaving = Math.round(unused80c * marginalRate * 1.04);
    if (potentialSaving > 0) {
      suggestions.push(
        `You can save up to ₹${potentialSaving.toLocaleString("en-IN")} more tax by investing ₹${unused80c.toLocaleString("en-IN")} in 80C instruments (ELSS, PPF, NPS)`,
      );
    }
  }
  if (!taxProfile.hasNps) {
    suggestions.push(
      "Start NPS (National Pension System) to get additional ₹50,000 deduction under Section 80CCD(1B)",
    );
  }
  if (!taxProfile.hasHealthInsurance) {
    suggestions.push(
      "Get health insurance to claim Section 80D deduction up to ₹25,000 (₹50,000 for senior citizen parents)",
    );
  }
  if (n(taxProfile.section80dParents) === 0 && taxProfile.parentsSeniorCitizen) {
    suggestions.push(
      "Your parents are senior citizens - you can claim up to ₹50,000 for their health insurance under 80D",
    );
  }
  if (oldRegimeTax > newRegimeTax) {
    suggestions.push(
      "New tax regime gives you lower tax liability. Consider switching if you cannot maximize deductions.",
    );
  } else {
    suggestions.push(
      "Old tax regime is better for you. Continue maximizing deductions to save more tax.",
    );
  }

  const nextSteps = buildNextSteps({
    taxProfile,
    unused80c,
    unusedNps,
    oldRegimeTax,
    newRegimeTax,
    oldRegimeTaxable,
    recommendedRegime,
    savingsPotential,
  });

  return {
    annualIncome,
    chosenRegime,
    oldRegime: {
      taxableIncome: oldRegimeTaxable,
      deductions,
      standardDeduction: OLD_STANDARD_DEDUCTION,
      taxPayable: Math.round(oldRegimeTax),
      effectiveRate: oldRegimeEffectiveRate.toFixed(2),
      marginalRate: getMarginalRate(oldRegimeTaxable, OLD_REGIME_SLABS),
      rebateApplied: oldRegimeTaxable <= OLD_REGIME_REBATE_LIMIT,
    },
    newRegime: {
      taxableIncome: newRegimeTaxable,
      deductions: NEW_STANDARD_DEDUCTION,
      standardDeduction: NEW_STANDARD_DEDUCTION,
      taxPayable: Math.round(newRegimeTax),
      effectiveRate: newRegimeEffectiveRate.toFixed(2),
      marginalRate: getMarginalRate(newRegimeTaxable, NEW_REGIME_SLABS),
      rebateApplied: newRegimeTaxable <= NEW_REGIME_REBATE_LIMIT,
    },
    savingsPotential,
    recommendedRegime,
    unused80c,
    unusedNps,
    suggestions,
    nextSteps,
  };
}

export type TaxComparison = ReturnType<typeof compareTaxRegimes>;
