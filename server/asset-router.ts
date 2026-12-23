import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { assetHoldings, financialProfiles, userProfiles } from "@db/schema";
import { eq } from "drizzle-orm";
import { safeDecimal } from "./lib/validation";
import { fetchAMFIData } from "./mf-router";
import { convertToINR, fetchQuote, searchSymbols } from "./lib/stock-prices";
import { getINRRates, getINRRatesWithMeta } from "./currency-router";
import { computePortfolioAnalytics } from "./lib/portfolio-analytics";

// Asset class parameters for CAPM/Mean-Variance Optimization
// Returns are post-tax, inflation-adjusted real returns
const ASSET_PARAMS: Record<string, {
  name: string;
  expectedReturn: number;
  volatility: number; // standard deviation
  taxEfficiency: number; // 0-1, higher = more tax efficient
  correlation: Record<string, number>;
}> = {
  equity: {
    name: "Equity / Mutual Funds",
    expectedReturn: 0.12,
    volatility: 0.18,
    taxEfficiency: 0.85, // LTCG @ 10% above 1L
    correlation: { debt: 0.1, gold: 0.15, real_estate: 0.3, liquid: 0.0, international: 0.65 },
  },
  debt: {
    name: "Debt / FD / PPF / Bonds",
    expectedReturn: 0.07,
    volatility: 0.04,
    taxEfficiency: 0.60, // interest taxed at slab
    correlation: { equity: 0.1, gold: 0.05, real_estate: 0.1, liquid: 0.3, international: 0.05 },
  },
  gold: {
    name: "Gold / Gold ETFs",
    expectedReturn: 0.08,
    volatility: 0.14,
    taxEfficiency: 0.70, // LTCG after 3 years with indexation
    correlation: { equity: 0.15, debt: 0.05, real_estate: 0.2, liquid: 0.0, international: 0.1 },
  },
  real_estate: {
    name: "Real Estate / REITs",
    expectedReturn: 0.10,
    volatility: 0.12,
    taxEfficiency: 0.75, // LTCG with indexation benefits
    correlation: { equity: 0.3, debt: 0.1, gold: 0.2, liquid: 0.0, international: 0.25 },
  },
  liquid: {
    name: "Liquid / Savings",
    expectedReturn: 0.04,
    volatility: 0.005,
    taxEfficiency: 0.50, // taxed as interest
    correlation: { equity: 0.0, debt: 0.3, gold: 0.0, real_estate: 0.0, international: 0.0 },
  },
  international: {
    name: "International Equity",
    expectedReturn: 0.11,
    volatility: 0.19,
    taxEfficiency: 0.80, // taxed as debt fund (slab rate)
    correlation: { equity: 0.65, debt: 0.05, gold: 0.1, real_estate: 0.25, liquid: 0.0 },
  },
};

// Sharpe ratio based optimal allocation using mean-variance framework
function meanVarianceOptimization(
  assetClasses: string[],
  riskTolerance: "low" | "medium" | "high",
): Record<string, number> {
  // Risk-free rate (approximate for India)
  const rf = 0.065;

  // Target volatility based on risk tolerance
  const targetVol = riskTolerance === "low" ? 0.08 : riskTolerance === "medium" ? 0.14 : 0.22;

  // Simplified: use inverse-volatility weighted allocation adjusted for returns
  let totalWeight = 0;
  const weights: Record<string, number> = {};

  for (const ac of assetClasses) {
    const params = ASSET_PARAMS[ac];
    if (!params) continue;
    const excessReturn = params.expectedReturn - rf;
    const sharpe = excessReturn / params.volatility;
    // Weight proportional to Sharpe ratio, inversely proportional to volatility
    const rawWeight = Math.max(sharpe, 0.05) / params.volatility;
    weights[ac] = rawWeight;
    totalWeight += rawWeight;
  }

  // Normalize
  for (const ac of assetClasses) {
    weights[ac] = totalWeight > 0 ? weights[ac] / totalWeight : 1 / assetClasses.length;
  }

  // Adjust toward target volatility using iterative approach
  const portfolioVol = calculatePortfolioVolatility(weights, assetClasses);
  if (portfolioVol > 0) {
    const scale = targetVol / portfolioVol;
    const clampedScale = Math.min(scale, 2.5); // cap leverage
    if (clampedScale < 1) {
      // Reduce risky assets, increase safe
      for (const ac of assetClasses) {
        const riskFactor = ASSET_PARAMS[ac].volatility / 0.15; // normalized
        weights[ac] *= (1 - (riskFactor - 0.5) * (1 - clampedScale) * 0.5);
      }
    }
  }

  // Re-normalize
  const sum = Object.values(weights).reduce((s, v) => s + v, 0);
  for (const ac of assetClasses) {
    weights[ac] = sum > 0 ? weights[ac] / sum : 1 / assetClasses.length;
  }

  // Ensure minimum allocations for diversification
  const minAlloc = 0.03;
  for (const ac of assetClasses) {
    if (weights[ac] < minAlloc && weights[ac] > 0) {
      weights[ac] = minAlloc;
    }
  }

  // Final normalization
  const finalSum = Object.values(weights).reduce((s, v) => s + v, 0);
  for (const ac of assetClasses) {
    weights[ac] = finalSum > 0 ? weights[ac] / finalSum : 1 / assetClasses.length;
  }

  return weights;
}

function calculatePortfolioVolatility(weights: Record<string, number>, assetClasses: string[]): number {
  let variance = 0;
  for (const i of assetClasses) {
    for (const j of assetClasses) {
      const wi = weights[i] ?? 0;
      const wj = weights[j] ?? 0;
      const vi = ASSET_PARAMS[i]?.volatility ?? 0;
      const vj = ASSET_PARAMS[j]?.volatility ?? 0;
      const corr = i === j ? 1 : (ASSET_PARAMS[i]?.correlation[j] ?? 0.1);
      variance += wi * wj * vi * vj * corr;
    }
  }
  return Math.sqrt(variance);
}

function calculatePortfolioReturn(weights: Record<string, number>, assetClasses: string[]): number {
  let totalReturn = 0;
  for (const ac of assetClasses) {
    totalReturn += (weights[ac] ?? 0) * (ASSET_PARAMS[ac]?.expectedReturn ?? 0);
  }
  return totalReturn;
}

// Efficient frontier points for visualization
function generateEfficientFrontier(assetClasses: string[]) {
  const rf = 0.065;
  const points = [];

  // Try different risk tolerance levels
  const riskLevels = ["low", "medium", "high"] as const;
  for (const risk of riskLevels) {
    const weights = meanVarianceOptimization(assetClasses, risk);
    const ret = calculatePortfolioReturn(weights, assetClasses);
    const vol = calculatePortfolioVolatility(weights, assetClasses);
    const sharpe = vol > 0 ? (ret - rf) / vol : 0;
    points.push({ risk, return: ret, volatility: vol, sharpe, weights });
  }

  return points;
}

type Db = ReturnType<typeof getDb>;

export type AggregatedAssetClass = {
  currentValue: number;
  monthlySip: number;
  expectedReturn: number;
  instruments: string[];
};

/**
 * Aggregate holdings by asset class using a value-weighted average expectedReturn
 * (falling back to arithmetic mean when all holdings in a class have zero value).
 */
export function aggregateHoldingsByAssetClass(
  holdings: Array<{
    assetClass: string;
    instrument: string;
    currentValue: number | string;
    monthlySip: number | string | null;
    expectedReturn: number | string | null;
  }>,
): Record<string, AggregatedAssetClass> {
  const accum: Record<
    string,
    {
      currentValue: number;
      monthlySip: number;
      weightedReturnSum: number;
      returnSum: number;
      count: number;
      instruments: string[];
    }
  > = {};

  for (const h of holdings) {
    const ac = h.assetClass;
    if (!accum[ac]) {
      accum[ac] = {
        currentValue: 0,
        monthlySip: 0,
        weightedReturnSum: 0,
        returnSum: 0,
        count: 0,
        instruments: [],
      };
    }
    const val = Math.max(0, Number(h.currentValue) || 0);
    const sip = Math.max(0, Number(h.monthlySip) || 0);
    const ret = Number(h.expectedReturn) || 0;
    accum[ac].currentValue += val;
    accum[ac].monthlySip += sip;
    accum[ac].weightedReturnSum += val * ret;
    accum[ac].returnSum += ret;
    accum[ac].count += 1;
    accum[ac].instruments.push(h.instrument);
  }

  const byAssetClass: Record<string, AggregatedAssetClass> = {};
  for (const [ac, d] of Object.entries(accum)) {
    const expectedReturn =
      d.currentValue > 0
        ? Math.round((d.weightedReturnSum / d.currentValue) * 100) / 100
        : d.count > 0
          ? Math.round((d.returnSum / d.count) * 100) / 100
          : 0;
    byAssetClass[ac] = {
      currentValue: d.currentValue,
      monthlySip: d.monthlySip,
      expectedReturn,
      instruments: d.instruments,
    };
  }
  return byAssetClass;
}

/**
 * Refresh NAV for all of a user's holdings that have a schemeCode + units.
 * Shared by the refreshAllNAV endpoint and the net-worth snapshot pipeline.
 */
export async function refreshAllNavValues(db: Db, userId: number) {
  const userHoldings = await db.query.assetHoldings.findMany({
    where: eq(assetHoldings.userId, userId),
  });
  const mfHoldings = userHoldings.filter(
    (h) => h.schemeCode && h.units && parseFloat(String(h.units)) > 0,
  );
  if (mfHoldings.length === 0) {
    return { updated: 0, skipped: 0, errors: [] as string[] };
  }
  const schemes = await fetchAMFIData();
  const schemeMap = new Map(schemes.map((s) => [s.schemeCode, s]));

  let updated = 0;
  let skipped = 0;
  const errors: string[] = [];

  await db.transaction(async (tx) => {
    for (const h of mfHoldings) {
      const scheme = schemeMap.get(h.schemeCode!);
      if (!scheme) {
        skipped++;
        continue;
      }
      const nav = parseFloat(scheme.nav);
      if (isNaN(nav) || nav <= 0) {
        errors.push(`${h.instrument}: invalid NAV`);
        continue;
      }
      const units = parseFloat(String(h.units));
      const newValue = nav * units;
      await tx.update(assetHoldings).set({
        currentValue: String(newValue.toFixed(2)),
        ...((!h.currency || h.currency.toUpperCase() === "INR")
          ? { nativeCurrentValue: String(newValue.toFixed(2)) }
          : {}),
        navDate: scheme.date,
      }).where(eq(assetHoldings.id, h.id));
      updated++;
    }
  });

  return { updated, skipped, errors };
}

/**
 * Refresh live market prices for all of a user's holdings with a ticker + units.
 * Shared by the refreshPrices endpoint and the net-worth snapshot pipeline.
 */
export async function refreshLivePrices(db: Db, userId: number) {
  const userHoldings = await db.query.assetHoldings.findMany({
    where: eq(assetHoldings.userId, userId),
  });
  const priced = userHoldings.filter(
    (h) => h.ticker && h.units && Number(h.units) > 0,
  );
  if (priced.length === 0) {
    return { updated: 0, errors: [] as string[] };
  }

  const inrRates = await getINRRates();
  let updated = 0;
  const errors: string[] = [];

  for (const h of priced) {
    const quote = await fetchQuote(h.ticker!);
    if (!quote) {
      errors.push(`${h.instrument}: no quote for ${h.ticker}`);
      continue;
    }
    const priceInr = quote.currency.toUpperCase() === "INR"
      ? quote.price
      : convertToINR(quote.price, quote.currency, inrRates);
    if (priceInr === null) {
      errors.push(`${h.instrument}: cannot convert ${quote.currency}`);
      continue;
    }
    const nativeValue = quote.price * Number(h.units);
    const newValue = priceInr * Number(h.units);
    const holdingCcy = (h.currency ?? "INR").toUpperCase();
    await db.update(assetHoldings).set({
      currentValue: String(newValue.toFixed(2)),
      ...(quote.currency.toUpperCase() === holdingCcy
        ? { nativeCurrentValue: String(nativeValue.toFixed(2)) }
        : holdingCcy === "INR"
          ? { nativeCurrentValue: String(newValue.toFixed(2)) }
          : {}),
      lastPrice: String(quote.price),
      priceCurrency: quote.currency,
      priceDate: quote.asOf.slice(0, 10),
    }).where(eq(assetHoldings.id, h.id));
    updated++;
  }

  return { updated, errors };
}

/**
 * Re-convert non-INR holdings' native values to canonical INR using latest FX rates.
 * - Manual (non-ticker) holdings: re-converts `nativeCurrentValue` -> `currentValue`.
 * - All non-INR holdings with native cost basis / SIP: re-converts `nativeInvestedAmount` and `nativeMonthlySip`.
 */
export async function refreshHoldingsFxValues(
  db: Db,
  userId: number,
  forceRefresh = false,
) {
  const userHoldings = await db.query.assetHoldings.findMany({
    where: eq(assetHoldings.userId, userId),
  });
  const foreignHoldings = userHoldings.filter(
    (h) => (h.currency ?? "INR").trim().toUpperCase() !== "INR",
  );
  if (foreignHoldings.length === 0) {
    return { updated: 0, errors: [] as string[], fxUpdatedAt: null as string | null, isFallback: false };
  }

  const meta = await getINRRatesWithMeta(forceRefresh);
  let updated = 0;
  const errors: string[] = [];

  for (const h of foreignHoldings) {
    const ccy = (h.currency ?? "INR").trim().toUpperCase();
    const rate = meta.rates[ccy];
    if (!rate || !Number.isFinite(rate) || rate <= 0) {
      errors.push(`${h.instrument}: unsupported currency ${ccy}`);
      continue;
    }

    const updates: Partial<typeof assetHoldings.$inferInsert> = {};
    if (!h.ticker && h.nativeCurrentValue != null) {
      const nativeVal = Number(h.nativeCurrentValue);
      if (Number.isFinite(nativeVal)) {
        updates.currentValue = String((Math.round(nativeVal * rate * 100) / 100).toFixed(2));
      }
    }
    if (h.nativeInvestedAmount != null) {
      const nativeInv = Number(h.nativeInvestedAmount);
      if (Number.isFinite(nativeInv)) {
        updates.investedAmount = String((Math.round(nativeInv * rate * 100) / 100).toFixed(2));
      }
    }
    if (h.nativeMonthlySip != null) {
      const nativeSip = Number(h.nativeMonthlySip);
      if (Number.isFinite(nativeSip)) {
        updates.monthlySip = String((Math.round(nativeSip * rate * 100) / 100).toFixed(2));
      }
    }

    if (Object.keys(updates).length > 0) {
      await db.update(assetHoldings).set(updates).where(eq(assetHoldings.id, h.id));
      updated++;
    }
  }

  return { updated, errors, fxUpdatedAt: meta.updatedAt, isFallback: meta.isFallback };
}

export const assetRouter = createRouter({
  listHoldings: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    return db.query.assetHoldings.findMany({
      where: eq(assetHoldings.userId, ctx.user.id),
      orderBy: (assetHoldings, { desc }) => [desc(assetHoldings.createdAt)],
    });
  }),

  createHolding: authedQuery
    .input(
      z.object({
        assetClass: z.enum(["equity", "debt", "gold", "real_estate", "liquid", "international"]),
        instrument: z.string().min(1).max(255),
        currentValue: safeDecimal({ min: 0 }).optional(),
        monthlySip: safeDecimal({ min: 0 }).default(0),
        expectedReturn: safeDecimal({ min: 0, max: 100 }),
        riskScore: safeDecimal({ min: 1, max: 10 }).default(5),
        taxTreatment: z.enum([
          "equity_ltcg", "debt_interest", "debt_ltcg", "gold_ltcg",
          "real_estate_ltcg", "tax_free", "epf_tax_deferred",
        ]).default("equity_ltcg"),
        schemeCode: z.string().max(20).optional(),
        units: safeDecimal({ min: 0 }).optional(),
        ticker: z.string().max(40).optional(),
        currency: z.string().length(3).default("INR"),
        nativeCurrentValue: safeDecimal({ min: 0 }).nullable().optional(),
        investedAmount: safeDecimal({ min: 0 }).nullable().optional(),
        nativeInvestedAmount: safeDecimal({ min: 0 }).nullable().optional(),
        platform: z.string().max(80).nullable().optional(),
        country: z.string().min(2).max(8).default("IN"),
        accountType: z.enum(["resident", "nre", "nro", "offshore", "pension"]).default("resident"),
        terPercent: safeDecimal({ min: 0, max: 10 }).nullable().optional(),
        assetClassLabel: z.string().trim().max(80).nullable().optional(),
        nativeMonthlySip: safeDecimal({ min: 0 }).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const currency = input.currency.trim().toUpperCase();
      const country = input.country.trim().toUpperCase();

      let fxToInr = 1;
      if (
        currency !== "INR" &&
        (input.nativeCurrentValue != null ||
          input.nativeInvestedAmount != null ||
          input.nativeMonthlySip != null)
      ) {
        const rates = await getINRRates();
        const rate = rates[currency];
        if (!rate || rate <= 0) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `Unsupported currency: ${currency}`,
          });
        }
        fxToInr = rate;
      }

      const nativeCurrent =
        input.nativeCurrentValue != null
          ? input.nativeCurrentValue
          : currency === "INR"
            ? (input.currentValue ?? 0)
            : null;
      const canonicalCurrent =
        input.nativeCurrentValue != null && currency !== "INR"
          ? Math.round(input.nativeCurrentValue * fxToInr * 100) / 100
          : (input.currentValue ?? input.nativeCurrentValue ?? 0);

      const nativeInvested =
        input.nativeInvestedAmount != null
          ? input.nativeInvestedAmount
          : currency === "INR" && input.investedAmount != null
            ? input.investedAmount
            : null;
      const canonicalInvested =
        input.nativeInvestedAmount != null && currency !== "INR"
          ? Math.round(input.nativeInvestedAmount * fxToInr * 100) / 100
          : (input.investedAmount ?? input.nativeInvestedAmount ?? null);

      const nativeSip =
        input.nativeMonthlySip != null
          ? input.nativeMonthlySip
          : currency === "INR"
            ? input.monthlySip
            : null;
      const canonicalSip =
        input.nativeMonthlySip != null && currency !== "INR"
          ? Math.round(input.nativeMonthlySip * fxToInr * 100) / 100
          : (input.nativeMonthlySip ?? input.monthlySip);

      await db.insert(assetHoldings).values({
        userId: ctx.user.id,
        assetClass: input.assetClass,
        assetClassLabel: input.assetClassLabel?.trim() || null,
        instrument: input.instrument,
        currentValue: String(canonicalCurrent),
        nativeCurrentValue: nativeCurrent != null ? String(nativeCurrent) : null,
        investedAmount: canonicalInvested != null ? String(canonicalInvested) : null,
        nativeInvestedAmount: nativeInvested != null ? String(nativeInvested) : null,
        monthlySip: String(canonicalSip),
        nativeMonthlySip: nativeSip != null ? String(nativeSip) : null,
        expectedReturn: String(input.expectedReturn),
        riskScore: String(input.riskScore),
        taxTreatment: input.taxTreatment,
        schemeCode: input.schemeCode ?? null,
        units: input.units != null ? String(input.units) : null,
        ticker: input.ticker ?? null,
        currency,
        platform: input.platform?.trim() || null,
        country,
        accountType: input.accountType,
        terPercent: input.terPercent != null ? String(input.terPercent) : null,
      });
      return { success: true };
    }),

  updateHolding: authedQuery
    .input(
      z.object({
        id: z.number(),
        assetClass: z.enum(["equity", "debt", "gold", "real_estate", "liquid", "international"]).optional(),
        assetClassLabel: z.string().trim().max(80).nullable().optional(),
        instrument: z.string().min(1).max(255).optional(),
        currentValue: safeDecimal({ min: 0 }).optional(),
        monthlySip: safeDecimal({ min: 0 }).optional(),
        nativeMonthlySip: safeDecimal({ min: 0 }).nullable().optional(),
        expectedReturn: safeDecimal({ min: 0, max: 100 }).optional(),
        schemeCode: z.string().max(20).nullable().optional(),
        units: safeDecimal({ min: 0 }).nullable().optional(),
        ticker: z.string().max(40).nullable().optional(),
        currency: z.string().length(3).optional(),
        nativeCurrentValue: safeDecimal({ min: 0 }).nullable().optional(),
        investedAmount: safeDecimal({ min: 0 }).nullable().optional(),
        nativeInvestedAmount: safeDecimal({ min: 0 }).nullable().optional(),
        platform: z.string().max(80).nullable().optional(),
        country: z.string().min(2).max(8).optional(),
        accountType: z.enum(["resident", "nre", "nro", "offshore", "pension"]).optional(),
        terPercent: safeDecimal({ min: 0, max: 10 }).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const holding = await db.query.assetHoldings.findFirst({
        where: eq(assetHoldings.id, input.id),
      });
      if (!holding || holding.userId !== ctx.user.id) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Holding not found" });
      }
      const nextCurrency = (input.currency ?? holding.currency ?? "INR").trim().toUpperCase();
      let fxToInr = 1;
      if (
        nextCurrency !== "INR" &&
        (input.nativeCurrentValue !== undefined ||
          input.nativeInvestedAmount !== undefined ||
          input.nativeMonthlySip !== undefined ||
          input.currency !== undefined)
      ) {
        const rates = await getINRRates();
        const rate = rates[nextCurrency];
        if (!rate || rate <= 0) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `Unsupported currency: ${nextCurrency}`,
          });
        }
        fxToInr = rate;
      }

      const updates: Partial<typeof assetHoldings.$inferInsert> = {};
      if (input.assetClass !== undefined) updates.assetClass = input.assetClass;
      if (input.assetClassLabel !== undefined) {
        updates.assetClassLabel = input.assetClassLabel?.trim() || null;
      }
      if (input.instrument !== undefined) updates.instrument = input.instrument;
      if (input.currency !== undefined) updates.currency = nextCurrency;
      if (input.nativeCurrentValue !== undefined) {
        updates.nativeCurrentValue =
          input.nativeCurrentValue != null ? String(input.nativeCurrentValue) : null;
        if (input.nativeCurrentValue != null) {
          const inrVal =
            nextCurrency === "INR"
              ? input.nativeCurrentValue
              : Math.round(input.nativeCurrentValue * fxToInr * 100) / 100;
          updates.currentValue = String(inrVal);
        }
      } else if (input.currentValue !== undefined) {
        updates.currentValue = String(input.currentValue);
        if (nextCurrency === "INR") {
          updates.nativeCurrentValue = String(input.currentValue);
        }
      } else if (input.currency !== undefined && holding.nativeCurrentValue != null) {
        const nativeVal = Number(holding.nativeCurrentValue);
        if (Number.isFinite(nativeVal)) {
          const inrVal =
            nextCurrency === "INR" ? nativeVal : Math.round(nativeVal * fxToInr * 100) / 100;
          updates.currentValue = String(inrVal);
        }
      }

      if (input.nativeInvestedAmount !== undefined) {
        updates.nativeInvestedAmount =
          input.nativeInvestedAmount != null ? String(input.nativeInvestedAmount) : null;
        if (input.nativeInvestedAmount != null) {
          const inrInv =
            nextCurrency === "INR"
              ? input.nativeInvestedAmount
              : Math.round(input.nativeInvestedAmount * fxToInr * 100) / 100;
          updates.investedAmount = String(inrInv);
        } else {
          updates.investedAmount = null;
        }
      } else if (input.investedAmount !== undefined) {
        updates.investedAmount =
          input.investedAmount != null ? String(input.investedAmount) : null;
        if (nextCurrency === "INR") {
          updates.nativeInvestedAmount =
            input.investedAmount != null ? String(input.investedAmount) : null;
        }
      }

      if (input.nativeMonthlySip !== undefined) {
        updates.nativeMonthlySip =
          input.nativeMonthlySip != null ? String(input.nativeMonthlySip) : null;
        if (input.nativeMonthlySip != null) {
          const inrSip =
            nextCurrency === "INR"
              ? input.nativeMonthlySip
              : Math.round(input.nativeMonthlySip * fxToInr * 100) / 100;
          updates.monthlySip = String(inrSip);
        } else {
          updates.monthlySip = "0";
        }
      } else if (input.monthlySip !== undefined) {
        updates.monthlySip = String(input.monthlySip);
        if (nextCurrency === "INR") {
          updates.nativeMonthlySip = String(input.monthlySip);
        }
      } else if (input.currency !== undefined && holding.nativeMonthlySip != null) {
        const nativeSip = Number(holding.nativeMonthlySip);
        if (Number.isFinite(nativeSip)) {
          const inrSip =
            nextCurrency === "INR" ? nativeSip : Math.round(nativeSip * fxToInr * 100) / 100;
          updates.monthlySip = String(inrSip);
        }
      }

      if (input.expectedReturn !== undefined) updates.expectedReturn = String(input.expectedReturn);
      if (input.schemeCode !== undefined) updates.schemeCode = input.schemeCode;
      if (input.units !== undefined) updates.units = input.units != null ? String(input.units) : null;
      if (input.ticker !== undefined) updates.ticker = input.ticker;
      if (input.platform !== undefined) updates.platform = input.platform?.trim() || null;
      if (input.country !== undefined) updates.country = input.country.trim().toUpperCase();
      if (input.accountType !== undefined) updates.accountType = input.accountType;
      if (input.terPercent !== undefined) {
        updates.terPercent = input.terPercent != null ? String(input.terPercent) : null;
      }

      if (Object.keys(updates).length === 0) {
        return { success: true };
      }
      await db.update(assetHoldings).set(updates).where(eq(assetHoldings.id, input.id));
      return { success: true };
    }),

  /** Re-convert non-INR holdings' native values/cost basis/SIP using fresh live FX rates. */
  refreshHoldingsFx: authedQuery.mutation(async ({ ctx }) => {
    return refreshHoldingsFxValues(getDb(), ctx.user.id, true);
  }),

  /**
   * Refresh NAV for a single holding using its schemeCode.
   * Fetches latest NAV from AMFI and recalculates currentValue = units × nav.
   */
  refreshNAV: authedQuery
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const holding = await db.query.assetHoldings.findFirst({
        where: eq(assetHoldings.id, input.id),
      });
      if (!holding || holding.userId !== ctx.user.id) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Holding not found" });
      }
      if (!holding.schemeCode || !holding.units) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "This holding has no scheme code or units — cannot auto-refresh NAV",
        });
      }
      const schemes = await fetchAMFIData();
      const scheme = schemes.find((s) => s.schemeCode === holding.schemeCode);
      if (!scheme) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: `Scheme ${holding.schemeCode} not found in AMFI data`,
        });
      }
      const nav = parseFloat(scheme.nav);
      if (isNaN(nav) || nav <= 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Invalid NAV value for scheme ${holding.schemeCode}`,
        });
      }
      const units = parseFloat(String(holding.units));
      const newValue = nav * units;
      await db.update(assetHoldings).set({
        currentValue: String(newValue.toFixed(2)),
        ...((!holding.currency || holding.currency.toUpperCase() === "INR")
          ? { nativeCurrentValue: String(newValue.toFixed(2)) }
          : {}),
        navDate: scheme.date,
      }).where(eq(assetHoldings.id, input.id));
      return { success: true, nav, navDate: scheme.date, newValue: Math.round(newValue) };
    }),

  /**
   * Refresh NAV for all holdings of the current user that have a schemeCode + units.
   * Single AMFI fetch, then update all matching holdings in a transaction.
   */
  refreshAllNAV: authedQuery.mutation(async ({ ctx }) => {
    return refreshAllNavValues(getDb(), ctx.user.id);
  }),

  /** Search exchange-traded tickers (stocks/ETFs) by name or symbol. */
  searchTicker: authedQuery
    .input(z.object({ query: z.string().min(2).max(60) }))
    .query(async ({ input }) => {
      return searchSymbols(input.query);
    }),

  /**
   * Refresh a single holding from its live market price (ticker + units).
   * Non-INR quotes are converted to INR at the current exchange rate.
   */
  refreshPrice: authedQuery
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const holding = await db.query.assetHoldings.findFirst({
        where: eq(assetHoldings.id, input.id),
      });
      if (!holding || holding.userId !== ctx.user.id) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Holding not found" });
      }
      if (!holding.ticker || !holding.units || Number(holding.units) <= 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "This holding has no ticker or units — cannot refresh live price",
        });
      }
      const quote = await fetchQuote(holding.ticker);
      if (!quote) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: `No live price found for ticker ${holding.ticker}`,
        });
      }
      const inrRates = quote.currency.toUpperCase() === "INR" ? { INR: 1 } : await getINRRates();
      const priceInr = quote.currency.toUpperCase() === "INR"
        ? quote.price
        : convertToINR(quote.price, quote.currency, inrRates);
      if (priceInr === null) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Cannot convert ${quote.currency} to INR`,
        });
      }
      const nativeValue = quote.price * Number(holding.units);
      const newValue = priceInr * Number(holding.units);
      const holdingCcy = (holding.currency ?? "INR").toUpperCase();
      await db.update(assetHoldings).set({
        currentValue: String(newValue.toFixed(2)),
        ...(quote.currency.toUpperCase() === holdingCcy
          ? { nativeCurrentValue: String(nativeValue.toFixed(2)) }
          : holdingCcy === "INR"
            ? { nativeCurrentValue: String(newValue.toFixed(2)) }
            : {}),
        lastPrice: String(quote.price),
        priceCurrency: quote.currency,
        priceDate: quote.asOf.slice(0, 10),
      }).where(eq(assetHoldings.id, input.id));
      return {
        success: true,
        price: quote.price,
        currency: quote.currency,
        priceInr: Math.round(priceInr * 100) / 100,
        priceDate: quote.asOf.slice(0, 10),
        newValue: Math.round(newValue),
      };
    }),

  /**
   * Refresh live prices for all of the user's holdings that have a ticker + units.
   * Fetches FX rates once, then walks tickers sequentially (polite to the API).
   */
  refreshPrices: authedQuery.mutation(async ({ ctx }) => {
    return refreshLivePrices(getDb(), ctx.user.id);
  }),

  deleteHolding: authedQuery
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const holding = await db.query.assetHoldings.findFirst({
        where: eq(assetHoldings.id, input.id),
      });
      if (!holding || holding.userId !== ctx.user.id) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Holding not found" });
      }
      await db.delete(assetHoldings).where(eq(assetHoldings.id, input.id));
      return { success: true };
    }),

  getEfficientFrontier: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const holdings = await db.query.assetHoldings.findMany({
      where: eq(assetHoldings.userId, ctx.user.id),
    });

    // Use holdings' asset classes or default set
    const assetClasses = holdings.length > 0
      ? [...new Set(holdings.map(h => h.assetClass))]
      : ["equity", "debt", "gold", "liquid"];

    const frontier = generateEfficientFrontier(assetClasses);

    return frontier.map(p => ({
      risk: p.risk,
      return: Math.round(p.return * 10000) / 100, // as percentage
      volatility: Math.round(p.volatility * 10000) / 100, // as percentage
      sharpe: Math.round(p.sharpe * 100) / 100,
      weights: Object.fromEntries(
        Object.entries(p.weights).map(([k, v]) => [k, Math.round(v * 100)])
      ),
    }));
  }),

  // Project each asset class forward
  projectByAssetClass: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const holdings = await db.query.assetHoldings.findMany({
      where: eq(assetHoldings.userId, ctx.user.id),
    });
    const uProfile = await db.query.userProfiles.findFirst({
      where: eq(userProfiles.userId, ctx.user.id),
    });
    const fProfile = await db.query.financialProfiles.findFirst({
      where: eq(financialProfiles.userId, ctx.user.id),
    });

    if (!uProfile || !fProfile) return null;

    const horizon = fProfile.planningHorizon ?? 30;
    const age = uProfile.age;

    // Aggregate holdings by asset class with value-weighted expected returns
    const byAssetClass = aggregateHoldingsByAssetClass(holdings);

    // Add defaults from financial profile if no holdings
    if (!byAssetClass["equity"] && Number(fProfile.equityInvestments) > 0) {
      byAssetClass["equity"] = {
        currentValue: Number(fProfile.equityInvestments),
        monthlySip: 0,
        expectedReturn: 12,
        instruments: ["Equity Investments"],
      };
    }
    if (!byAssetClass["debt"] && Number(fProfile.debtInvestments) > 0) {
      byAssetClass["debt"] = {
        currentValue: Number(fProfile.debtInvestments),
        monthlySip: 0,
        expectedReturn: 7,
        instruments: ["Debt Investments"],
      };
    }
    if (!byAssetClass["gold"] && Number(fProfile.gold) > 0) {
      byAssetClass["gold"] = {
        currentValue: Number(fProfile.gold),
        monthlySip: 0,
        expectedReturn: 8,
        instruments: ["Gold"],
      };
    }
    if (!byAssetClass["real_estate"] && Number(fProfile.realEstate) > 0) {
      byAssetClass["real_estate"] = {
        currentValue: Number(fProfile.realEstate),
        monthlySip: 0,
        expectedReturn: 10,
        instruments: ["Real Estate"],
      };
    }

    // Project each asset class
    const projections: Array<{
      year: number;
      age: number;
      assetClass: string;
      assetName: string;
      projectedValue: number;
      contributions: number;
      returns: number;
      expectedReturn: number;
    }> = [];

    for (const [ac, data] of Object.entries(byAssetClass)) {
      let value = data.currentValue;
      let totalContributions = data.currentValue;
      const annualReturn = data.expectedReturn / 100;
      const monthlySip = data.monthlySip;

      for (let year = 1; year <= horizon; year++) {
        const yearlyContribution = monthlySip * 12;
        value = (value + yearlyContribution) * (1 + annualReturn);
        totalContributions += yearlyContribution;

        projections.push({
          year,
          age: age + year,
          assetClass: ac,
          assetName: ASSET_PARAMS[ac]?.name ?? ac,
          projectedValue: Math.round(value),
          contributions: Math.round(totalContributions),
          returns: Math.round(value - totalContributions),
          expectedReturn: data.expectedReturn,
        });
      }
    }

    // Also calculate optimal allocation using CAPM/Efficient Frontier (read-only query, no DB writes)
    const allAssetClasses = Object.keys(byAssetClass);
    const riskTolerance = age < 35 ? "high" : age < 50 ? "medium" : "low";
    const optimalWeights =
      allAssetClasses.length > 0 ? meanVarianceOptimization(allAssetClasses, riskTolerance) : {};
    const portfolioReturn =
      allAssetClasses.length > 0 ? calculatePortfolioReturn(optimalWeights, allAssetClasses) : 0;
    const portfolioVol =
      allAssetClasses.length > 0 ? calculatePortfolioVolatility(optimalWeights, allAssetClasses) : 0;
    const sharpeRatio =
      portfolioVol > 0 ? Math.round(((portfolioReturn - 0.065) / portfolioVol) * 100) / 100 : 0;

    // Current allocation
    const totalValue = Object.values(byAssetClass).reduce((s, d) => s + d.currentValue, 0);
    const currentWeights: Record<string, number> = {};
    for (const [ac, data] of Object.entries(byAssetClass)) {
      currentWeights[ac] = totalValue > 0 ? data.currentValue / totalValue : 0;
    }

    return {
      assetClasses: allAssetClasses.map(ac => ({
        class: ac,
        name: ASSET_PARAMS[ac]?.name ?? ac,
        currentValue: byAssetClass[ac]?.currentValue ?? 0,
        monthlySip: byAssetClass[ac]?.monthlySip ?? 0,
        expectedReturn: byAssetClass[ac]?.expectedReturn ?? 0,
        volatility: Math.round((ASSET_PARAMS[ac]?.volatility ?? 0.1) * 100),
        taxEfficiency: Math.round((ASSET_PARAMS[ac]?.taxEfficiency ?? 0.5) * 100),
        currentWeight: Math.round((currentWeights[ac] ?? 0) * 100),
        optimalWeight: Math.round((optimalWeights[ac] ?? 0) * 100),
        instruments: byAssetClass[ac]?.instruments ?? [],
      })),
      projections,
      optimalPortfolio: {
        expectedReturn: Math.round(portfolioReturn * 10000) / 100,
        volatility: Math.round(portfolioVol * 10000) / 100,
        sharpeRatio,
        riskTolerance,
        weights: Object.fromEntries(
          Object.entries(optimalWeights).map(([k, v]) => [k, Math.round(v * 100)])
        ),
      },
    };
  }),

  /** Portfolio health check: drift from optimal allocation + rebalancing alerts */
  portfolioHealth: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const holdings = await db.query.assetHoldings.findMany({
      where: eq(assetHoldings.userId, ctx.user.id),
    });
    const uProfile = await db.query.userProfiles.findFirst({
      where: eq(userProfiles.userId, ctx.user.id),
    });

    if (holdings.length === 0) return null;

    const age = uProfile?.age ?? 30;
    const riskTolerance = age < 35 ? "high" : age < 50 ? "medium" : "low";
    const assetClasses = [...new Set(holdings.map((h) => h.assetClass))];
    const optimalWeights = meanVarianceOptimization(assetClasses, riskTolerance);

    // Current weights
    const totalValue = holdings.reduce((s, h) => s + Number(h.currentValue), 0);
    const currentByClass: Record<string, number> = {};
    for (const h of holdings) {
      currentByClass[h.assetClass] = (currentByClass[h.assetClass] ?? 0) + Number(h.currentValue);
    }
    const currentWeights: Record<string, number> = {};
    for (const ac of assetClasses) {
      currentWeights[ac] = totalValue > 0 ? (currentByClass[ac] ?? 0) / totalValue : 0;
    }

    // Drift = |current - optimal|
    const DRIFT_THRESHOLD = 0.05; // 5% threshold for rebalancing alert
    const driftAlerts: Array<{
      assetClass: string;
      assetName: string;
      currentPct: number;
      optimalPct: number;
      driftPct: number;
      action: "increase" | "decrease" | "ok";
      amountToRebalance: number;
    }> = [];

    let totalDrift = 0;
    for (const ac of assetClasses) {
      const current = currentWeights[ac] ?? 0;
      const optimal = optimalWeights[ac] ?? 0;
      const drift = current - optimal;
      totalDrift += Math.abs(drift);

      const action: "increase" | "decrease" | "ok" =
        drift > DRIFT_THRESHOLD ? "decrease" : drift < -DRIFT_THRESHOLD ? "increase" : "ok";

      driftAlerts.push({
        assetClass: ac,
        assetName: ASSET_PARAMS[ac]?.name ?? ac,
        currentPct: Math.round(current * 100),
        optimalPct: Math.round(optimal * 100),
        driftPct: Math.round(drift * 100),
        action,
        amountToRebalance: Math.round(Math.abs(drift) * totalValue),
      });
    }

    // Concentration risk: any single holding > 25% of portfolio
    const concentrationAlerts = holdings
      .filter((h) => totalValue > 0 && Number(h.currentValue) / totalValue > 0.25)
      .map((h) => ({
        instrument: h.instrument,
        assetClass: h.assetClass,
        value: Number(h.currentValue),
        portfolioPct: Math.round((Number(h.currentValue) / totalValue) * 100),
      }));

    // Weighted average portfolio return
    const weightedReturn = holdings.reduce((s, h) => {
      const w = totalValue > 0 ? Number(h.currentValue) / totalValue : 0;
      return s + w * Number(h.expectedReturn);
    }, 0);

    // Weighted risk score
    const weightedRisk = holdings.reduce((s, h) => {
      const w = totalValue > 0 ? Number(h.currentValue) / totalValue : 0;
      return s + w * Number(h.riskScore);
    }, 0);

    const needsRebalancing = totalDrift > DRIFT_THRESHOLD * 2;

    return {
      totalValue: Math.round(totalValue),
      holdingsCount: holdings.length,
      weightedReturn: Math.round(weightedReturn * 100) / 100,
      weightedRiskScore: Math.round(weightedRisk * 10) / 10,
      riskTolerance,
      needsRebalancing,
      totalDriftPct: Math.round(totalDrift * 100),
      driftAlerts: driftAlerts.filter((d) => d.action !== "ok"),
      concentrationAlerts,
      allAllocations: driftAlerts,
    };
  }),

  /** Cost basis P&L, currency/country/platform exposure, repatriability & fee drag analytics. */
  portfolioAnalytics: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const holdings = await db.query.assetHoldings.findMany({
      where: eq(assetHoldings.userId, ctx.user.id),
    });
    return computePortfolioAnalytics(holdings);
  }),
});
