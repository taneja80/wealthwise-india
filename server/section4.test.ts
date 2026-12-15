import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { aggregateHoldingsByAssetClass } from "./asset-router";
import { computeMonthlyRecurringTotal, computeUpcomingDebits } from "./recurring-router";

describe("aggregateHoldingsByAssetClass", () => {
  it("computes value-weighted average expectedReturn instead of max", () => {
    const result = aggregateHoldingsByAssetClass([
      {
        assetClass: "equity",
        instrument: "Large Cap Core",
        currentValue: "900000",
        monthlySip: "10000",
        expectedReturn: "10",
      },
      {
        assetClass: "equity",
        instrument: "Small Cap Satellite",
        currentValue: "100000",
        monthlySip: "5000",
        expectedReturn: "20",
      },
    ]);

    expect(result.equity.currentValue).toBe(1_000_000);
    expect(result.equity.monthlySip).toBe(15_000);
    // (0.9 * 10) + (0.1 * 20) = 11%, not Math.max = 20%
    expect(result.equity.expectedReturn).toBe(11);
  });

  it("falls back to arithmetic mean when all holdings have zero value", () => {
    const result = aggregateHoldingsByAssetClass([
      {
        assetClass: "debt",
        instrument: "Bond A",
        currentValue: "0",
        monthlySip: "0",
        expectedReturn: "6",
      },
      {
        assetClass: "debt",
        instrument: "Bond B",
        currentValue: "0",
        monthlySip: "0",
        expectedReturn: "8",
      },
    ]);

    expect(result.debt.expectedReturn).toBe(7);
  });
});

describe("recurring calculations (IST & date bounds)", () => {
  const now = new Date("2026-05-10T10:00:00.000Z"); // 2026-05-10 IST (Sunday)

  it("excludes expired and future transactions from monthlyTotal", () => {
    const total = computeMonthlyRecurringTotal(
      [
        { amount: "10000", frequency: "monthly", startDate: "2025-01-01", endDate: null },
        { amount: "5000", frequency: "monthly", startDate: "2024-01-01", endDate: "2026-05-01" }, // expired
        { amount: "7000", frequency: "monthly", startDate: "2026-06-01", endDate: null }, // future
      ],
      now,
    );

    expect(total).toBe(10_000);
  });

  it("matches weekly recurring transactions using dueDay (1=Mon..7=Sun)", () => {
    const debits = computeUpcomingDebits(
      [
        {
          id: 1,
          name: "Weekly SIP Wednesday",
          type: "sip",
          amount: "2000",
          frequency: "weekly",
          dueDay: 3, // Wednesday
          startDate: "2026-01-01", // Thursday! Should NOT lock to Thursday when dueDay=3
          endDate: null,
          autoPay: true,
        },
      ],
      7,
      now,
    );

    expect(debits).toHaveLength(1);
    expect(debits[0]?.date).toBe("2026-05-13"); // Wednesday
  });
});

describe("currency rate fallback caching", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-10T10:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("marks fallback rates as isFallback and retries after short backoff instead of 1 hour", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          result: "success",
          rates: { INR: 1, USD: 1 / 86.0 },
        }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const { getINRRatesWithMeta } = await import("./currency-router");

    const first = await getINRRatesWithMeta();
    expect(first.isFallback).toBe(true);
    expect(first.updatedAt).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Within 60s backoff window: uses cached fallback without hammering upstream
    vi.advanceTimersByTime(30_000);
    const second = await getINRRatesWithMeta();
    expect(second.isFallback).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // After 61s backoff elapses: retries upstream and recovers live rates
    vi.advanceTimersByTime(31_000);
    const third = await getINRRatesWithMeta();
    expect(third.isFallback).toBe(false);
    expect(third.rates.USD).toBeCloseTo(86.0, 2);
    expect(third.updatedAt).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
