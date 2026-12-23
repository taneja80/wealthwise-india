import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { userProfiles, financialProfiles } from "@db/schema";
import { eq } from "drizzle-orm";
import { safeDecimal } from "./lib/validation";
import { getINRRatesWithMeta } from "./currency-router";
import {
  computeFinancialProfileTotalsInr,
  type FinancialProfileCurrencyEntries,
} from "@contracts/financial-profile";
import { CORE_ASSET_CLASSES } from "@contracts/constants";

const currencyMoneyItemSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().trim().max(120).default(""),
  amount: safeDecimal({ min: 0 }),
  currency: z
    .string()
    .trim()
    .length(3)
    .transform((c) => c.toUpperCase()),
});

const profileAssetItemSchema = z.object({
  id: z.string().min(1).max(64),
  assetClass: z.enum(CORE_ASSET_CLASSES),
  assetClassLabel: z.string().trim().min(1).max(80),
  label: z.string().trim().max(120).optional(),
  amount: safeDecimal({ min: 0 }),
  currency: z
    .string()
    .trim()
    .length(3)
    .transform((c) => c.toUpperCase()),
});

export const currencyEntriesSchema = z.object({
  version: z.literal(1).default(1),
  fxUpdatedAt: z.string().max(64).nullable().optional(),
  incomeItems: z.array(currencyMoneyItemSchema).max(50).default([]),
  expenseItems: z.array(currencyMoneyItemSchema).max(50).default([]),
  emergencyFundItems: z.array(currencyMoneyItemSchema).max(50).default([]),
  liabilityItems: z.array(currencyMoneyItemSchema).max(50).default([]),
  assetItems: z.array(profileAssetItemSchema).max(50).default([]),
});

type Db = ReturnType<typeof getDb>;

/**
 * Recompute canonical INR columns on `financial_profiles` from saved `currencyEntries`.
 * Shared by `profile.refreshFinancialProfileFx` and `netWorth.snapshot`.
 */
export async function refreshProfileFxForUser(
  db: Db,
  userId: number,
  forceRefresh = false,
): Promise<{ updated: boolean; fxUpdatedAt: string | null; isFallback: boolean }> {
  const existing = await db.query.financialProfiles.findFirst({
    where: eq(financialProfiles.userId, userId),
  });
  if (!existing || !existing.currencyEntries) {
    return { updated: false, fxUpdatedAt: null, isFallback: false };
  }

  const meta = await getINRRatesWithMeta(forceRefresh);
  const totals = computeFinancialProfileTotalsInr(existing.currencyEntries, meta.rates);
  const nextEntries: FinancialProfileCurrencyEntries = {
    ...existing.currencyEntries,
    fxUpdatedAt: meta.updatedAt,
  };

  await db
    .update(financialProfiles)
    .set({
      monthlyIncome: String(totals.monthlyIncome),
      monthlyExpenses: String(totals.monthlyExpenses),
      emergencyFund: String(totals.emergencyFund),
      totalAssets: String(totals.totalAssets),
      totalLiabilities: String(totals.totalLiabilities),
      equityInvestments: String(totals.equityInvestments),
      debtInvestments: String(totals.debtInvestments),
      realEstate: String(totals.realEstate),
      gold: String(totals.gold),
      otherAssets: String(totals.otherAssets),
      currencyEntries: nextEntries,
      updatedAt: new Date(),
    })
    .where(eq(financialProfiles.userId, userId));

  return { updated: true, fxUpdatedAt: meta.updatedAt, isFallback: meta.isFallback };
}

export const profileRouter = createRouter({
  getUserProfile: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const profile = await db.query.userProfiles.findFirst({
      where: eq(userProfiles.userId, ctx.user.id),
    });
    return profile ?? null;
  }),

  createUserProfile: authedQuery
    .input(
      z.object({
        age: z.number().min(18).max(100),
        profession: z.string().min(1).max(255),
        familyStatus: z.enum(["single", "married", "married_with_children", "retired"]),
        dependents: z.number().min(0).max(20).default(0),
        city: z.string().max(255).optional(),
        residencyStatus: z.enum(["resident", "nri", "rnor", "oci"]).optional(),
        residenceCountry: z.string().min(2).max(8).optional(),
        displayCurrency: z.string().length(3).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const normalized = {
        ...input,
        ...(input.residenceCountry ? { residenceCountry: input.residenceCountry.toUpperCase() } : {}),
        ...(input.displayCurrency ? { displayCurrency: input.displayCurrency.toUpperCase() } : {}),
      };
      return db.transaction(async (tx) => {
        const existing = await tx.query.userProfiles.findFirst({
          where: eq(userProfiles.userId, ctx.user.id),
        });
        if (existing) {
          await tx
            .update(userProfiles)
            .set({ ...normalized, updatedAt: new Date() })
            .where(eq(userProfiles.userId, ctx.user.id));
          return { success: true, updated: true };
        }
        await tx.insert(userProfiles).values({
          ...normalized,
          userId: ctx.user.id,
        });
        return { success: true, updated: false };
      });
    }),

  updateDisplayPreferences: authedQuery
    .input(
      z.object({
        residencyStatus: z.enum(["resident", "nri", "rnor", "oci"]).optional(),
        residenceCountry: z.string().min(2).max(8).optional(),
        displayCurrency: z.string().length(3).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const updates: Partial<typeof userProfiles.$inferInsert> = {};
      if (input.residencyStatus !== undefined) updates.residencyStatus = input.residencyStatus;
      if (input.residenceCountry !== undefined) {
        updates.residenceCountry = input.residenceCountry.toUpperCase();
      }
      if (input.displayCurrency !== undefined) {
        updates.displayCurrency = input.displayCurrency.toUpperCase();
      }
      if (Object.keys(updates).length === 0) {
        return { success: true };
      }
      const db = getDb();
      await db
        .update(userProfiles)
        .set({ ...updates, updatedAt: new Date() })
        .where(eq(userProfiles.userId, ctx.user.id));
      return { success: true };
    }),

  getFinancialProfile: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const profile = await db.query.financialProfiles.findFirst({
      where: eq(financialProfiles.userId, ctx.user.id),
    });
    return profile ?? null;
  }),

  createFinancialProfile: authedQuery
    .input(
      z.object({
        monthlyIncome: safeDecimal({ min: 0 }).optional(),
        monthlyExpenses: safeDecimal({ min: 0 }).optional(),
        emergencyFund: safeDecimal({ min: 0 }).default(0),
        totalAssets: safeDecimal({ min: 0 }).default(0),
        totalLiabilities: safeDecimal({ min: 0 }).default(0),
        equityInvestments: safeDecimal({ min: 0 }).default(0),
        debtInvestments: safeDecimal({ min: 0 }).default(0),
        realEstate: safeDecimal({ min: 0 }).default(0),
        gold: safeDecimal({ min: 0 }).default(0),
        otherAssets: safeDecimal({ min: 0 }).default(0),
        inflationScenario: z.enum(["low", "moderate", "high"]).default("moderate"),
        planningHorizon: z.number().int().min(1).max(50).default(30),
        currencyEntries: currencyEntriesSchema.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      let data: {
        monthlyIncome: string;
        monthlyExpenses: string;
        emergencyFund: string;
        totalAssets: string;
        totalLiabilities: string;
        equityInvestments: string;
        debtInvestments: string;
        realEstate: string;
        gold: string;
        otherAssets: string;
        inflationScenario: "low" | "moderate" | "high";
        planningHorizon: number;
        currencyEntries?: FinancialProfileCurrencyEntries;
      };

      if (input.currencyEntries) {
        const meta = await getINRRatesWithMeta();
        const entries: FinancialProfileCurrencyEntries = {
          version: 1,
          fxUpdatedAt: meta.updatedAt,
          incomeItems: input.currencyEntries.incomeItems,
          expenseItems: input.currencyEntries.expenseItems,
          emergencyFundItems: input.currencyEntries.emergencyFundItems,
          liabilityItems: input.currencyEntries.liabilityItems,
          assetItems: input.currencyEntries.assetItems,
        };
        let totals;
        try {
          totals = computeFinancialProfileTotalsInr(entries, meta.rates);
        } catch (err) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: err instanceof Error ? err.message : "Invalid currency entry",
          });
        }
        data = {
          monthlyIncome: String(totals.monthlyIncome),
          monthlyExpenses: String(totals.monthlyExpenses),
          emergencyFund: String(totals.emergencyFund),
          totalAssets: String(totals.totalAssets),
          totalLiabilities: String(totals.totalLiabilities),
          equityInvestments: String(totals.equityInvestments),
          debtInvestments: String(totals.debtInvestments),
          realEstate: String(totals.realEstate),
          gold: String(totals.gold),
          otherAssets: String(totals.otherAssets),
          inflationScenario: input.inflationScenario,
          planningHorizon: input.planningHorizon,
          currencyEntries: entries,
        };
      } else {
        // Legacy flat INR payload — explicitly omit `currencyEntries` on update so we never wipe it.
        data = {
          monthlyIncome: String(input.monthlyIncome ?? 0),
          monthlyExpenses: String(input.monthlyExpenses ?? 0),
          emergencyFund: String(input.emergencyFund),
          totalAssets: String(input.totalAssets),
          totalLiabilities: String(input.totalLiabilities),
          equityInvestments: String(input.equityInvestments),
          debtInvestments: String(input.debtInvestments),
          realEstate: String(input.realEstate),
          gold: String(input.gold),
          otherAssets: String(input.otherAssets),
          inflationScenario: input.inflationScenario,
          planningHorizon: input.planningHorizon,
        };
      }

      return db.transaction(async (tx) => {
        const existing = await tx.query.financialProfiles.findFirst({
          where: eq(financialProfiles.userId, ctx.user.id),
        });
        if (existing) {
          await tx
            .update(financialProfiles)
            .set({ ...data, updatedAt: new Date() })
            .where(eq(financialProfiles.userId, ctx.user.id));
          return { success: true, updated: true };
        }
        await tx.insert(financialProfiles).values({
          ...data,
          userId: ctx.user.id,
        });
        return { success: true, updated: false };
      });
    }),

  updatePlanningSettings: authedQuery
    .input(
      z.object({
        inflationScenario: z.enum(["low", "moderate", "high"]).optional(),
        planningHorizon: z.number().int().min(1).max(50).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const updates: Partial<typeof financialProfiles.$inferInsert> = {};
      if (input.inflationScenario !== undefined) updates.inflationScenario = input.inflationScenario;
      if (input.planningHorizon !== undefined) updates.planningHorizon = input.planningHorizon;
      if (Object.keys(updates).length === 0) {
        return { success: true };
      }
      const db = getDb();
      await db
        .update(financialProfiles)
        .set({ ...updates, updatedAt: new Date() })
        .where(eq(financialProfiles.userId, ctx.user.id));
      return { success: true };
    }),

  refreshFinancialProfileFx: authedQuery.mutation(async ({ ctx }) => {
    try {
      return await refreshProfileFxForUser(getDb(), ctx.user.id, true);
    } catch (err) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: err instanceof Error ? err.message : "Could not refresh FX rates",
      });
    }
  }),
});
