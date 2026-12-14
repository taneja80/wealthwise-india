import { describe, it, expect } from "vitest";
import {
  compareTargetVsActual,
  mfSearchPathForClass,
  DEFAULT_DRIFT_THRESHOLD_PCT,
} from "./portfolio-gaps";

describe("compareTargetVsActual", () => {
  it("returns null when holdings or targets are empty", () => {
    expect(
      compareTargetVsActual([{ assetClass: "equity", recommendedAmount: 100 }], []),
    ).toBeNull();
    expect(
      compareTargetVsActual([], [{ assetClass: "equity", currentValue: 100 }]),
    ).toBeNull();
  });

  it("flags underweight equity and overweight debt", () => {
    const result = compareTargetVsActual(
      [
        { assetClass: "equity", recommendedAmount: 70_000 },
        { assetClass: "debt", recommendedAmount: 30_000 },
      ],
      [
        { assetClass: "equity", currentValue: 40_000 },
        { assetClass: "debt", currentValue: 60_000 },
      ],
    );

    expect(result).not.toBeNull();
    expect(result!.totalHoldingsValue).toBe(100_000);
    expect(result!.hasGaps).toBe(true);

    const equity = result!.rows.find((r) => r.assetClass === "equity")!;
    const debt = result!.rows.find((r) => r.assetClass === "debt")!;

    expect(equity.targetPct).toBe(70);
    expect(equity.actualPct).toBe(40);
    expect(equity.action).toBe("increase");
    expect(equity.amountToMove).toBe(30_000);

    expect(debt.targetPct).toBe(30);
    expect(debt.actualPct).toBe(60);
    expect(debt.action).toBe("decrease");
  });

  it("treats small diffs as ok within threshold", () => {
    const result = compareTargetVsActual(
      [
        { assetClass: "equity", recommendedAmount: 50_000 },
        { assetClass: "debt", recommendedAmount: 50_000 },
      ],
      [
        { assetClass: "equity", currentValue: 51_000 },
        { assetClass: "debt", currentValue: 49_000 },
      ],
      { driftThresholdPct: DEFAULT_DRIFT_THRESHOLD_PCT },
    );

    expect(result!.hasGaps).toBe(false);
    expect(result!.gaps).toHaveLength(0);
    expect(result!.rows.every((r) => r.action === "ok")).toBe(true);
  });

  it("includes classes present only on one side", () => {
    const result = compareTargetVsActual(
      [{ assetClass: "equity", recommendedAmount: 100_000 }],
      [
        { assetClass: "equity", currentValue: 80_000 },
        { assetClass: "gold", currentValue: 20_000 },
      ],
    );

    const gold = result!.rows.find((r) => r.assetClass === "gold")!;
    expect(gold.targetPct).toBe(0);
    expect(gold.actualPct).toBe(20);
    expect(gold.action).toBe("decrease");
  });
});

describe("mfSearchPathForClass", () => {
  it("deep-links equity gaps to a useful MF query", () => {
    expect(mfSearchPathForClass("equity")).toContain("/mf-search?");
    expect(mfSearchPathForClass("equity")).toContain("class=equity");
    expect(mfSearchPathForClass("equity")).toContain("q=");
  });
});
