import { z } from "zod";
import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { taxProfiles } from "@db/schema";
import { eq } from "drizzle-orm";
import { safeDecimal } from "./lib/validation";
import {
  compareTaxRegimes,
  type TaxProfileInput,
} from "./lib/tax-calc";
import { computeIndiaTaxableAnnualIncomeInr } from "@contracts/financial-profile";

// Re-export pure helpers so existing tests / imports keep working
export {
  OLD_REGIME_SLABS,
  NEW_REGIME_SLABS,
  NEW_REGIME_REBATE_LIMIT,
  OLD_REGIME_REBATE_LIMIT,
  calculateTax,
  calculateOldRegimeDeductions,
  calculateOldRegimeTaxableIncome,
  calculateNewRegimeTaxableIncome,
  applyRebate,
  getMarginalRate,
  compareTaxRegimes,
  type TaxSlab,
  type TaxProfileInput,
  type TaxNextStep,
  type TaxComparison,
} from "./lib/tax-calc";

const taxProfileInputSchema = z.object({
  regime: z.enum(["old", "new"]).default("old"),
  section80c: safeDecimal({ min: 0 }).default(0),
  section80dSelf: safeDecimal({ min: 0 }).default(0),
  section80dParents: safeDecimal({ min: 0 }).default(0),
  section80ccd1b: safeDecimal({ min: 0 }).default(0),
  section24b: safeDecimal({ min: 0 }).default(0),
  section80e: safeDecimal({ min: 0 }).default(0),
  section80g: safeDecimal({ min: 0 }).default(0),
  hraExemption: safeDecimal({ min: 0 }).default(0),
  ltaClaimed: z.boolean().default(false),
  hasNps: z.boolean().default(false),
  hasPpf: z.boolean().default(false),
  hasEpf: z.boolean().default(false),
  hasHealthInsurance: z.boolean().default(false),
  parentsSeniorCitizen: z.boolean().default(false),
});

const emptyTaxProfile: TaxProfileInput = {
  regime: "old",
  section80c: "0",
  section80dSelf: "0",
  section80dParents: "0",
  section80ccd1b: "0",
  section24b: "0",
  section80e: "0",
  section80g: "0",
  hraExemption: "0",
  ltaClaimed: false,
  hasNps: false,
  hasPpf: false,
  hasEpf: false,
  hasHealthInsurance: false,
  parentsSeniorCitizen: false,
};

async function loadIncomeContext(userId: number): Promise<{
  annualIncomeInr: number;
  totalGlobalAnnualIncomeInr: number;
  source: "india_inr_items" | "total_profile";
  residencyStatus: string;
} | null> {
  const db = getDb();
  const { financialProfiles, userProfiles } = await import("@db/schema");
  const [fProfile, uProfile] = await Promise.all([
    db.query.financialProfiles.findFirst({
      where: eq(financialProfiles.userId, userId),
    }),
    db.query.userProfiles.findFirst({
      where: eq(userProfiles.userId, userId),
    }),
  ]);
  if (!fProfile) return null;
  const residencyStatus = (uProfile?.residencyStatus ?? "resident").toLowerCase();
  const computed = computeIndiaTaxableAnnualIncomeInr(fProfile, residencyStatus);
  return {
    ...computed,
    residencyStatus,
  };
}

export const taxRouter = createRouter({
  getProfile: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const profile = await db.query.taxProfiles.findFirst({
      where: eq(taxProfiles.userId, ctx.user.id),
    });
    return profile ?? null;
  }),

  saveProfile: authedQuery
    .input(taxProfileInputSchema)
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const data: Record<string, string | number | boolean | Date | null | undefined> = {
        regime: input.regime,
        section80c: String(input.section80c),
        section80dSelf: String(input.section80dSelf),
        section80dParents: String(input.section80dParents),
        section80ccd1b: String(input.section80ccd1b),
        section24b: String(input.section24b),
        section80e: String(input.section80e),
        section80g: String(input.section80g),
        hraExemption: String(input.hraExemption),
        ltaClaimed: input.ltaClaimed,
        hasNps: input.hasNps,
        hasPpf: input.hasPpf,
        hasEpf: input.hasEpf,
        hasHealthInsurance: input.hasHealthInsurance,
        parentsSeniorCitizen: input.parentsSeniorCitizen,
      };
      await db.transaction(async (tx) => {
        const existing = await tx.query.taxProfiles.findFirst({
          where: eq(taxProfiles.userId, ctx.user.id),
        });
        if (existing) {
          await tx
            .update(taxProfiles)
            .set({ ...data, updatedAt: new Date() })
            .where(eq(taxProfiles.userId, ctx.user.id));
        } else {
          await tx.insert(taxProfiles).values({ ...data, userId: ctx.user.id });
        }
      });
      return { success: true };
    }),

  /** Live draft comparison — does not persist. */
  preview: authedQuery
    .input(
      taxProfileInputSchema.extend({
        annualIncomeOverride: safeDecimal({ min: 0 }).nullable().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const loaded = await loadIncomeContext(ctx.user.id);
      if (!loaded) return null;
      const hasOverride =
        input.annualIncomeOverride !== undefined && input.annualIncomeOverride !== null;
      const effectiveAnnualIncome = hasOverride
        ? Number(input.annualIncomeOverride)
        : loaded.annualIncomeInr;
      return {
        ...compareTaxRegimes(effectiveAnnualIncome, input),
        incomeContext: {
          effectiveAnnualIncome,
          defaultAnnualIncome: loaded.annualIncomeInr,
          totalGlobalAnnualIncome: loaded.totalGlobalAnnualIncomeInr,
          source: hasOverride ? ("override" as const) : loaded.source,
          residencyStatus: loaded.residencyStatus,
        },
      };
    }),

  calculate: authedQuery
    .input(
      z
        .object({
          annualIncomeOverride: safeDecimal({ min: 0 }).nullable().optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const db = getDb();
      const profile = await db.query.taxProfiles.findFirst({
        where: eq(taxProfiles.userId, ctx.user.id),
      });

      const loaded = await loadIncomeContext(ctx.user.id);
      if (!loaded) return null;

      const hasOverride =
        input?.annualIncomeOverride !== undefined && input?.annualIncomeOverride !== null;
      const effectiveAnnualIncome = hasOverride
        ? Number(input.annualIncomeOverride)
        : loaded.annualIncomeInr;

      const taxProfile: TaxProfileInput = profile ?? emptyTaxProfile;
      return {
        ...compareTaxRegimes(effectiveAnnualIncome, taxProfile),
        incomeContext: {
          effectiveAnnualIncome,
          defaultAnnualIncome: loaded.annualIncomeInr,
          totalGlobalAnnualIncome: loaded.totalGlobalAnnualIncomeInr,
          source: hasOverride ? ("override" as const) : loaded.source,
          residencyStatus: loaded.residencyStatus,
        },
      };
    }),
});
