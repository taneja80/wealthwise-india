/**
 * Goal-based target allocation vs actual holdings.
 * Used by allocation.compareToHoldings and unit tests.
 */

export type GapAction = "increase" | "decrease" | "ok";

export type TargetAllocationInput = {
  assetClass: string;
  recommendedAmount: number;
};

export type HoldingValueInput = {
  assetClass: string;
  currentValue: number;
};

export type AllocationGapRow = {
  assetClass: string;
  targetPct: number;
  actualPct: number;
  diffPct: number;
  amountToMove: number;
  action: GapAction;
};

export type PortfolioGapsResult = {
  totalHoldingsValue: number;
  totalRecommendedAmount: number;
  rows: AllocationGapRow[];
  gaps: AllocationGapRow[];
  hasGaps: boolean;
  /** Sum of |diffPct| across classes — rough imbalance score */
  totalAbsDiffPct: number;
};

export const DEFAULT_DRIFT_THRESHOLD_PCT = 3;

/** Suggested MF search seeds when a class is underweight. */
export const MF_SEARCH_HINTS: Record<string, { query: string; label: string }> = {
  equity: { query: "Nifty 50 Index", label: "equity index / large-cap funds" },
  debt: { query: "Corporate Bond", label: "debt / bond funds" },
  gold: { query: "Gold", label: "gold funds / ETFs" },
  liquid: { query: "Liquid Fund", label: "liquid / overnight funds" },
  international: { query: "International", label: "international equity funds" },
  real_estate: { query: "REIT", label: "REIT / real-estate funds" },
};

/**
 * Compare goal-weighted target mix (by recommended ₹) to current holdings mix.
 * Returns null-ish empty when either side has no value to compare.
 */
export function compareTargetVsActual(
  targets: TargetAllocationInput[],
  holdings: HoldingValueInput[],
  options?: { driftThresholdPct?: number },
): PortfolioGapsResult | null {
  const driftThreshold = options?.driftThresholdPct ?? DEFAULT_DRIFT_THRESHOLD_PCT;

  const totalRecommendedAmount = targets.reduce(
    (sum, t) => sum + Math.max(0, Number(t.recommendedAmount) || 0),
    0,
  );
  const totalHoldingsValue = holdings.reduce(
    (sum, h) => sum + Math.max(0, Number(h.currentValue) || 0),
    0,
  );

  if (totalRecommendedAmount <= 0 || totalHoldingsValue <= 0) {
    return null;
  }

  const targetByClass: Record<string, number> = {};
  for (const t of targets) {
    const cls = t.assetClass;
    targetByClass[cls] = (targetByClass[cls] ?? 0) + Math.max(0, Number(t.recommendedAmount) || 0);
  }

  const actualByClass: Record<string, number> = {};
  for (const h of holdings) {
    const cls = h.assetClass;
    actualByClass[cls] = (actualByClass[cls] ?? 0) + Math.max(0, Number(h.currentValue) || 0);
  }

  const allClasses = [
    ...new Set([...Object.keys(targetByClass), ...Object.keys(actualByClass)]),
  ].sort();

  const rows: AllocationGapRow[] = allClasses.map((assetClass) => {
    const targetPct =
      ((targetByClass[assetClass] ?? 0) / totalRecommendedAmount) * 100;
    const actualPct = ((actualByClass[assetClass] ?? 0) / totalHoldingsValue) * 100;
    const diffPct = actualPct - targetPct;
    const amountToMove = Math.round((Math.abs(diffPct) / 100) * totalHoldingsValue);
    const action: GapAction =
      diffPct > driftThreshold
        ? "decrease"
        : diffPct < -driftThreshold
          ? "increase"
          : "ok";

    return {
      assetClass,
      targetPct: Math.round(targetPct),
      actualPct: Math.round(actualPct),
      diffPct: Math.round(diffPct),
      amountToMove,
      action,
    };
  });

  const gaps = rows.filter((r) => r.action !== "ok");
  const totalAbsDiffPct = rows.reduce((sum, r) => sum + Math.abs(r.diffPct), 0);

  return {
    totalHoldingsValue: Math.round(totalHoldingsValue),
    totalRecommendedAmount: Math.round(totalRecommendedAmount),
    rows,
    gaps,
    hasGaps: gaps.length > 0,
    totalAbsDiffPct,
  };
}

/** Build a deep-link into MF Search for an underweight class. */
export function mfSearchPathForClass(assetClass: string): string {
  const hint = MF_SEARCH_HINTS[assetClass];
  if (!hint) return `/mf-search?class=${encodeURIComponent(assetClass)}`;
  const params = new URLSearchParams({
    class: assetClass,
    q: hint.query,
  });
  return `/mf-search?${params.toString()}`;
}
