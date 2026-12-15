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

async function loadAnnualIncome(userId: number): Promise<number | null> {
  const db = getDb();
  const { financialProfiles } = await import("@db/schema");
  const fProfile = await db.query.financialProfiles.findFirst({
    where: eq(financialProfiles.userId, userId),
  });
  if (!fProfile) return null;
  return Number(fProfile.monthlyIncome) * 12;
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
  preview: authedQuery.input(taxProfileInputSchema).query(async ({ ctx, input }) => {
    const annualIncome = await loadAnnualIncome(ctx.user.id);
    if (annualIncome === null) return null;
    return compareTaxRegimes(annualIncome, input);
  }),

  calculate: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const profile = await db.query.taxProfiles.findFirst({
      where: eq(taxProfiles.userId, ctx.user.id),
    });

    const annualIncome = await loadAnnualIncome(ctx.user.id);
    if (annualIncome === null) return null;

    const taxProfile: TaxProfileInput = profile ?? emptyTaxProfile;
    return compareTaxRegimes(annualIncome, taxProfile);
  }),
});
