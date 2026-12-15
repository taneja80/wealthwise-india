import { z } from "zod";
import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import {
  actionChecklistItems,
  assetHoldings,
  financialProfiles,
  investmentAllocations,
  userProfiles,
} from "@db/schema";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getINRRates } from "./currency-router";
import {
  computeCrossBorderGuardrails,
  computeLtcgHarvestingPlan,
  computeRebalanceOrders,
  generateActionChecklist,
} from "@contracts/portfolio-intelligence";

const DEFAULT_TARGET_ALLOCATION_PCT: Record<string, number> = {
  equity: 55,
  debt: 20,
  international: 15,
  gold: 5,
  liquid: 5,
  real_estate: 0,
};

export const intelligenceRouter = createRouter({
  overview: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const [uProfile, fProfile, holdings, allocations, savedChecklist, inrRates] = await Promise.all([
      db.query.userProfiles.findFirst({ where: eq(userProfiles.userId, ctx.user.id) }),
      db.query.financialProfiles.findFirst({ where: eq(financialProfiles.userId, ctx.user.id) }),
      db.query.assetHoldings.findMany({ where: eq(assetHoldings.userId, ctx.user.id) }),
      db.query.investmentAllocations.findMany({
        where: eq(investmentAllocations.userId, ctx.user.id),
      }),
      db.query.actionChecklistItems.findMany({
        where: eq(actionChecklistItems.userId, ctx.user.id),
        orderBy: [desc(actionChecklistItems.createdAt)],
      }),
      getINRRates(),
    ]);

    const ltcgPlan = computeLtcgHarvestingPlan(holdings);
    const guardrails = computeCrossBorderGuardrails({
      residencyStatus: uProfile?.residencyStatus ?? "resident",
      residenceCountry: uProfile?.residenceCountry ?? "IN",
      holdings,
      inrRates,
    });

    const actualByClass: Record<string, number> = {};
    for (const h of holdings) {
      const val = Math.max(0, Number(h.currentValue) || 0);
      if (val > 0) {
        actualByClass[h.assetClass] = (actualByClass[h.assetClass] ?? 0) + val;
      }
    }

    const recommendedByClass: Record<string, number> = {};
    let totalRec = 0;
    for (const a of allocations) {
      const amt = Math.max(0, Number(a.recommendedAmount) || 0);
      if (amt > 0) {
        recommendedByClass[a.assetClass] = (recommendedByClass[a.assetClass] ?? 0) + amt;
        totalRec += amt;
      }
    }

    const hasGoalTargets = totalRec > 0;
    const targetPctByClass: Record<string, number> = hasGoalTargets
      ? Object.fromEntries(
          Object.entries(recommendedByClass).map(([cls, amt]) => [
            cls,
            Math.round((amt / totalRec) * 1000) / 10,
          ]),
        )
      : { ...DEFAULT_TARGET_ALLOCATION_PCT };

    const rebalance =
      holdings.length > 0
        ? computeRebalanceOrders({
            actualByClass,
            targetPctByClass,
            newCashInr: 0,
            mode: "buy_only",
            driftThresholdPct: 5,
          })
        : null;

    const monthlyExpenses = Number(fProfile?.monthlyExpenses ?? 0);
    const emergencyFund = Number(fProfile?.emergencyFund ?? 0);
    const emergencyMonths = monthlyExpenses > 0 ? emergencyFund / monthlyExpenses : null;

    const generated = generateActionChecklist({
      ltcgPlan,
      guardrails,
      rebalance,
      emergencyMonths,
    });

    const savedByKey = new Map(
      savedChecklist.filter((c) => c.itemKey).map((c) => [c.itemKey!, c]),
    );

    const smartChecklist = generated.map((item) => {
      const saved = savedByKey.get(item.itemKey);
      return {
        ...item,
        id: saved?.id ?? null,
        completed: saved?.completed ?? false,
        completedAt: saved?.completedAt ?? null,
      };
    });

    const customTasks = savedChecklist.filter((c) => !c.itemKey);

    return {
      residencyStatus: uProfile?.residencyStatus ?? "resident",
      residenceCountry: uProfile?.residenceCountry ?? "IN",
      hasGoalTargets,
      actualByClass,
      targetPctByClass,
      ltcgPlan,
      guardrails,
      rebalance,
      smartChecklist,
      customTasks,
    };
  }),

  toggleChecklistItem: authedQuery
    .input(
      z.object({
        id: z.number().int().positive().optional(),
        itemKey: z.string().trim().min(1).max(120).optional(),
        title: z.string().trim().min(1).max(255).optional(),
        category: z.string().trim().min(1).max(40).default("general"),
        priority: z.enum(["high", "medium", "low"]).default("medium"),
        completed: z.boolean(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const completedAt = input.completed ? new Date() : null;

      if (input.id) {
        await db
          .update(actionChecklistItems)
          .set({ completed: input.completed, completedAt, updatedAt: new Date() })
          .where(
            and(
              eq(actionChecklistItems.id, input.id),
              eq(actionChecklistItems.userId, ctx.user.id),
            ),
          );
        return { success: true as const };
      }

      if (input.itemKey) {
        const existing = await db.query.actionChecklistItems.findFirst({
          where: and(
            eq(actionChecklistItems.userId, ctx.user.id),
            eq(actionChecklistItems.itemKey, input.itemKey),
          ),
        });
        if (existing) {
          await db
            .update(actionChecklistItems)
            .set({
              completed: input.completed,
              completedAt,
              title: input.title ?? existing.title,
              updatedAt: new Date(),
            })
            .where(eq(actionChecklistItems.id, existing.id));
        } else {
          await db.insert(actionChecklistItems).values({
            userId: ctx.user.id,
            itemKey: input.itemKey,
            title: input.title ?? input.itemKey,
            category: input.category,
            priority: input.priority,
            completed: input.completed,
            completedAt,
          });
        }
        return { success: true as const };
      }

      return { success: false as const };
    }),

  addCustomTask: authedQuery
    .input(
      z.object({
        title: z.string().trim().min(1).max(255),
        category: z.enum(["tax", "nri", "rebalance", "fees", "general"]).default("general"),
        priority: z.enum(["high", "medium", "low"]).default("medium"),
        notes: z.string().trim().max(1000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const [inserted] = await db
        .insert(actionChecklistItems)
        .values({
          userId: ctx.user.id,
          itemKey: null,
          title: input.title,
          category: input.category,
          priority: input.priority,
          notes: input.notes ?? null,
          completed: false,
        })
        .returning();
      return inserted;
    }),

  deleteCustomTask: authedQuery
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      await db
        .delete(actionChecklistItems)
        .where(
          and(
            eq(actionChecklistItems.id, input.id),
            eq(actionChecklistItems.userId, ctx.user.id),
            isNull(actionChecklistItems.itemKey),
          ),
        );
      return { success: true as const };
    }),
});
