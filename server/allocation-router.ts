import { z } from "zod";
import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { investmentAllocations, goals, assetHoldings } from "@db/schema";
import { eq, and } from "drizzle-orm";
import { enforceRateLimit, RateLimits } from "./lib/rate-limit";
import {
  compareTargetVsActual,
  mfSearchPathForClass,
  MF_SEARCH_HINTS,
} from "./lib/portfolio-gaps";

const assetClassValues = ["equity", "debt", "gold", "real_estate", "liquid", "international"] as const;
const riskLevels = ["conservative", "moderate", "aggressive"] as const;

type AssetClass = (typeof assetClassValues)[number];
type RiskLevel = (typeof riskLevels)[number];

const assetClassReturns: Record<string, number> = {
  equity: 12,
  debt: 7,
  gold: 8,
  real_estate: 10,
  liquid: 4,
  international: 11,
};

const isAssetClass = (value: string): value is AssetClass => assetClassValues.includes(value as AssetClass);
const isRiskLevel = (value: string): value is RiskLevel => riskLevels.includes(value as RiskLevel);

/** Pure allocator used by generate + unit tests. */
export function getAllocationForGoal(
  category: string,
  timelineYears: number,
  priority: string,
  monthlyContribution: number,
) {
  let baseAllocation: Record<string, number>;

  if (timelineYears <= 3) {
    baseAllocation = {
      debt: 60,
      liquid: 25,
      gold: 10,
      equity: 5,
      real_estate: 0,
      international: 0,
    };
  } else if (timelineYears <= 7) {
    baseAllocation = {
      debt: 40,
      equity: 35,
      gold: 10,
      liquid: 10,
      real_estate: 5,
      international: 0,
    };
  } else if (timelineYears <= 15) {
    baseAllocation = {
      equity: 50,
      debt: 25,
      real_estate: 10,
      gold: 5,
      international: 5,
      liquid: 5,
    };
  } else {
    baseAllocation = {
      equity: 60,
      debt: 15,
      real_estate: 10,
      international: 8,
      gold: 4,
      liquid: 3,
    };
  }

  if (category === "retirement") {
    baseAllocation.equity = Math.min((baseAllocation.equity ?? 0) + 5, 70);
    baseAllocation.debt = Math.max((baseAllocation.debt ?? 0) - 5, 10);
  } else if (category === "emergency") {
    baseAllocation = {
      liquid: 50,
      debt: 40,
      equity: 5,
      gold: 5,
      real_estate: 0,
      international: 0,
    };
  } else if (category === "home") {
    baseAllocation.debt = Math.min((baseAllocation.debt ?? 0) + 10, 50);
    baseAllocation.real_estate = Math.min((baseAllocation.real_estate ?? 0) + 5, 20);
  }

  if (priority === "high") {
    const shift = Math.min(5, Math.max(0, (baseAllocation.equity ?? 0) - 5));
    baseAllocation.debt = Math.min((baseAllocation.debt ?? 0) + shift, 60);
    baseAllocation.equity = (baseAllocation.equity ?? 0) - shift;
  }

  const total = Object.values(baseAllocation).reduce((a, b) => a + b, 0);
  if (total !== 100) {
    const diff = 100 - total;
    baseAllocation.debt = (baseAllocation.debt ?? 0) + diff;
  }

  const equityExposure = (baseAllocation.equity ?? 0) + (baseAllocation.international ?? 0);
  const goalRiskLevel: RiskLevel =
    equityExposure >= 50
      ? "aggressive"
      : equityExposure >= 25
        ? "moderate"
        : "conservative";

  const allocations = [];
  const totalContribution = monthlyContribution * 12 * timelineYears;
  for (const [assetClass, percent] of Object.entries(baseAllocation)) {
    if (percent > 0) {
      allocations.push({
        assetClass,
        allocationPercent: percent,
        recommendedAmount: Math.round((totalContribution * percent) / 100),
        expectedReturn: assetClassReturns[assetClass] ?? 8,
        riskLevel: goalRiskLevel,
      });
    }
  }

  return allocations;
}

export const allocationRouter = createRouter({
  /**
   * Regenerate and persist investment allocations.
   * Must be a mutation: this deletes and rewrites rows (never a GET/query).
   */
  generate: authedQuery.mutation(async ({ ctx }) => {
    enforceRateLimit(ctx, "allocation:generate", RateLimits.mutation);

    const db = getDb();
    const goalList = await db.query.goals.findMany({
      where: eq(goals.userId, ctx.user.id),
    });

    const allAllocations: Array<{
      id: number;
      goalId: number;
      goalName: string;
      assetClass: string;
      allocationPercent: number;
      recommendedAmount: number;
      expectedReturn: number;
      riskLevel: string;
    }> = [];

    const pendingRows: Array<{
      goalId: number;
      goalName: string;
      assetClass: AssetClass;
      allocationPercent: number;
      recommendedAmount: number;
      expectedReturn: number;
      riskLevel: RiskLevel;
    }> = [];

    for (const goal of goalList) {
      const allocations = getAllocationForGoal(
        goal.category,
        goal.timelineYears,
        goal.priority ?? "medium",
        Number(goal.monthlyContribution),
      );

      for (const alloc of allocations) {
        pendingRows.push({
          goalId: goal.id,
          goalName: goal.name,
          assetClass: isAssetClass(alloc.assetClass) ? alloc.assetClass : "equity",
          allocationPercent: alloc.allocationPercent,
          recommendedAmount: alloc.recommendedAmount,
          expectedReturn: alloc.expectedReturn,
          riskLevel: isRiskLevel(alloc.riskLevel) ? alloc.riskLevel : "moderate",
        });
      }
    }

    // Use a transaction so delete + batch insert are atomic
    await db.transaction(async (tx) => {
      await tx
        .delete(investmentAllocations)
        .where(eq(investmentAllocations.userId, ctx.user.id));

      if (pendingRows.length > 0) {
        const inserted = await tx
          .insert(investmentAllocations)
          .values(
            pendingRows.map((row) => ({
              userId: ctx.user.id,
              goalId: row.goalId,
              assetClass: row.assetClass,
              allocationPercent: String(row.allocationPercent),
              recommendedAmount: String(row.recommendedAmount),
              expectedReturn: String(row.expectedReturn),
              riskLevel: row.riskLevel,
            })),
          )
          .returning({ id: investmentAllocations.id });

        for (let i = 0; i < pendingRows.length; i++) {
          const row = pendingRows[i]!;
          allAllocations.push({
            id: inserted[i]!.id,
            goalId: row.goalId,
            goalName: row.goalName,
            assetClass: row.assetClass,
            allocationPercent: row.allocationPercent,
            recommendedAmount: row.recommendedAmount,
            expectedReturn: row.expectedReturn,
            riskLevel: row.riskLevel,
          });
        }
      }
    });

    return allAllocations;
  }),

  get: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const allocs = await db.query.investmentAllocations.findMany({
      where: eq(investmentAllocations.userId, ctx.user.id),
    });

    const goalList = await db.query.goals.findMany({
      where: eq(goals.userId, ctx.user.id),
    });

    return allocs.map((a) => ({
      ...a,
      goalName: goalList.find((g) => g.id === a.goalId)?.name ?? "",
    }));
  }),

  getByGoal: authedQuery
    .input(z.object({ goalId: z.number() }))
    .query(async ({ ctx, input }) => {
      const db = getDb();
      return db.query.investmentAllocations.findMany({
        where: and(
          eq(investmentAllocations.userId, ctx.user.id),
          eq(investmentAllocations.goalId, input.goalId),
        ),
      });
    }),

  /**
   * Goal-based target mix vs current holdings — actionable allocation gaps.
   */
  compareToHoldings: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const [allocs, holdings] = await Promise.all([
      db.query.investmentAllocations.findMany({
        where: eq(investmentAllocations.userId, ctx.user.id),
      }),
      db.query.assetHoldings.findMany({
        where: eq(assetHoldings.userId, ctx.user.id),
      }),
    ]);

    const comparison = compareTargetVsActual(
      allocs.map((a) => ({
        assetClass: a.assetClass,
        recommendedAmount: Number(a.recommendedAmount),
      })),
      holdings.map((h) => ({
        assetClass: h.assetClass,
        currentValue: Number(h.currentValue),
      })),
    );

    if (!comparison) {
      return {
        ready: false as const,
        reason:
          allocs.length === 0
            ? ("no_targets" as const)
            : holdings.length === 0
              ? ("no_holdings" as const)
              : ("no_value" as const),
        comparison: null,
        actions: [],
      };
    }

    const actions = comparison.gaps.map((gap) => {
      const hint = MF_SEARCH_HINTS[gap.assetClass];
      return {
        ...gap,
        mfSearchPath:
          gap.action === "increase" ? mfSearchPathForClass(gap.assetClass) : null,
        mfHintLabel: hint?.label ?? null,
        holdingsPath: "/assets",
        primaryCta:
          gap.action === "increase"
            ? ("search_funds" as const)
            : ("review_holdings" as const),
      };
    });

    return {
      ready: true as const,
      reason: null,
      comparison,
      actions,
    };
  }),
});
