import { z } from "zod";
import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { retirementModels, userProfiles, financialProfiles, assetHoldings } from "@db/schema";
import { eq } from "drizzle-orm";
import { safeDecimal } from "./lib/validation";
import { getINRRates } from "./currency-router";
import {
  buildStreamsFromHoldings,
  DEFAULT_RETIREMENT_RESERVES,
  getDefaultDestinations,
  runMultiLocationRetirementPlan,
  summarizeExistingHoldingsSplit,
  type ContributionPlanConfig,
  type RetirementDestination,
  type RetirementReserve,
} from "@contracts/retirement-planner";

const reserveSchema = z.object({
  id: z.string().min(1).max(60),
  name: z.string().trim().min(1).max(120),
  category: z.enum(["medical", "education", "housing", "relocation", "legacy", "other"]),
  amountInr: z.number().finite().min(0).max(1e11),
  inflateToRetirement: z.boolean(),
  inflationRatePct: z.number().finite().min(0).max(25),
});

const contributionStreamSchema = z.object({
  id: z.string().min(1).max(60),
  name: z.string().trim().min(1).max(120),
  currency: z.string().trim().min(3).max(8),
  monthlyAmount: z.number().finite().min(0).max(1e9),
  annualStepUpPct: z.number().finite().min(-10).max(50),
  expectedReturnPct: z.number().finite().min(0).max(40),
});

const contributionPlanSchema = z.object({
  inrDepreciationPct: z.number().finite().min(-5).max(15),
  existingInrReturnPct: z.number().finite().min(0).max(30),
  existingForeignReturnPct: z.number().finite().min(0).max(30),
  streams: z.array(contributionStreamSchema).max(12),
});

const destinationSchema = z.object({
  id: z.string().min(1).max(60),
  name: z.string().trim().min(1).max(120),
  countryCode: z.string().trim().min(2).max(8),
  currency: z.string().trim().min(3).max(8),
  housingMode: z.enum(["owned", "renting"]),
  monthlyLivingBudget: z.number().finite().min(0).max(1e8),
  monthlyRentBudget: z.number().finite().min(0).max(1e8),
  localInflationPct: z.number().finite().min(0).max(25),
  effectiveTaxRatePct: z.number().finite().min(0).max(60),
  portfolioYieldPct: z.number().finite().min(0).max(20),
  capitalGrowthPct: z.number().finite().min(0).max(25),
  monthlyOtherIncome: z.number().finite().min(0).max(1e8),
});

/**
 * Compute target retirement corpus at retirement age using a safe withdrawal rate.
 * Shared by `calculate` and `monteCarlo` so both endpoints use identical targets.
 */
export function computeRetirementCorpusNeeded(opts: {
  currentMonthlyExpense: number;
  lifestyleInflationPct: number;
  yearsToRetirement: number;
  postRetirementExpensePercent: number;
  monthlyPension: number;
  rentalIncomePostRetirement: number;
  safeWithdrawalRate?: number;
}): number {
  const safeYears = Math.max(0, opts.yearsToRetirement);
  const finalMonthly =
    opts.currentMonthlyExpense *
    Math.pow(1 + opts.lifestyleInflationPct / 100, safeYears);
  const annualNeed = finalMonthly * (opts.postRetirementExpensePercent / 100) * 12;
  const annualIncomeSources =
    (opts.monthlyPension + opts.rentalIncomePostRetirement) * 12;
  const netAnnualNeed = Math.max(annualNeed - annualIncomeSources, 0);
  return netAnnualNeed / (opts.safeWithdrawalRate ?? 0.035);
}

export const retirementRouter = createRouter({
  getModel: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const model = await db.query.retirementModels.findFirst({
      where: eq(retirementModels.userId, ctx.user.id),
    });
    return model ?? null;
  }),

  saveModel: authedQuery
    .input(
      z.object({
        retirementAge: z.number().int().min(40).max(75).default(60),
        currentMonthlyExpense: safeDecimal({ min: 0 }),
        postRetirementExpensePercent: z.number().int().min(30).max(120).default(70),
        healthcareInflation: safeDecimal({ min: 5, max: 20 }).default(10),
        lifestyleInflation: safeDecimal({ min: 3, max: 15 }).default(6),
        lifeExpectancy: z.number().int().min(60).max(100).default(85),
        desiredCorpus: safeDecimal({ min: 0 }).default(0),
        monthlyPension: safeDecimal({ min: 0 }).default(0),
        rentalIncomePostRetirement: safeDecimal({ min: 0 }).default(0),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const data: Record<string, string | number | boolean | Date | null | undefined> = {
        retirementAge: input.retirementAge,
        currentMonthlyExpense: String(input.currentMonthlyExpense),
        postRetirementExpensePercent: input.postRetirementExpensePercent,
        healthcareInflation: String(input.healthcareInflation),
        lifestyleInflation: String(input.lifestyleInflation),
        lifeExpectancy: input.lifeExpectancy,
        desiredCorpus: String(input.desiredCorpus),
        monthlyPension: String(input.monthlyPension),
        rentalIncomePostRetirement: String(input.rentalIncomePostRetirement),
      };
      await db.transaction(async (tx) => {
        const existing = await tx.query.retirementModels.findFirst({
          where: eq(retirementModels.userId, ctx.user.id),
        });
        if (existing) {
          await tx
            .update(retirementModels)
            .set({ ...data, updatedAt: new Date() })
            .where(eq(retirementModels.userId, ctx.user.id));
        } else {
          await tx.insert(retirementModels).values({ ...data, userId: ctx.user.id });
        }
      });
      return { success: true };
    }),

  calculate: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const model = await db.query.retirementModels.findFirst({
      where: eq(retirementModels.userId, ctx.user.id),
    });
    const uProfile = await db.query.userProfiles.findFirst({
      where: eq(userProfiles.userId, ctx.user.id),
    });
    const fProfile = await db.query.financialProfiles.findFirst({
      where: eq(financialProfiles.userId, ctx.user.id),
    });

    if (!uProfile || !fProfile) return null;

    const age = uProfile.age;
    const modelData = model ?? {
      retirementAge: 60,
      currentMonthlyExpense: fProfile.monthlyExpenses ?? "0",
      postRetirementExpensePercent: 70,
      healthcareInflation: "10.00",
      lifestyleInflation: "6.00",
      lifeExpectancy: 85,
      desiredCorpus: "0",
      monthlyPension: "0",
      rentalIncomePostRetirement: "0",
    };

    const retirementAge = modelData.retirementAge ?? 60;
    const yearsToRetirement = Math.max(retirementAge - age, 0);
    const effectiveRetirementAge = Math.max(retirementAge, age);
    const yearsInRetirement = Math.max(
      (modelData.lifeExpectancy ?? 85) - effectiveRetirementAge,
      0,
    );
    const currentMonthlyExpense = Number(modelData.currentMonthlyExpense);
    const expensePercent = (modelData.postRetirementExpensePercent ?? 70) / 100;
    const healthcareInflation = Number(modelData.healthcareInflation) / 100;
    const lifestyleInflation = Number(modelData.lifestyleInflation) / 100;
    const monthlyPension = Number(modelData.monthlyPension);
    const monthlyRental = Number(modelData.rentalIncomePostRetirement);
    const portfolioReturn = 0.08; // post-retirement conservative return

    // Build pre-retirement projections
    const preRetirementYears = [];
    for (let y = 1; y <= yearsToRetirement; y++) {
      const futureAge = age + y;
      const inflatedExpense = currentMonthlyExpense * Math.pow(1 + lifestyleInflation, y);
      const annualExpense = inflatedExpense * 12;
      const income = Number(fProfile.monthlyIncome) * 12 * Math.pow(1.05, y);
      const savings = income - annualExpense;
      preRetirementYears.push({
        year: y,
        age: futureAge,
        phase: "pre-retirement" as const,
        annualIncome: Math.round(income),
        annualExpense: Math.round(annualExpense),
        monthlyExpense: Math.round(inflatedExpense),
        annualSavings: Math.round(savings),
      });
    }

    // Build post-retirement projections
    const postRetirementYears = [];
    const firstRetirementYearExpense = currentMonthlyExpense * Math.pow(1 + lifestyleInflation, yearsToRetirement) * expensePercent;
    for (let y = 1; y <= yearsInRetirement; y++) {
      const yearFromNow = yearsToRetirement + y;
      const futureAge = age + yearFromNow;
      // Healthcare costs rise faster in retirement
      const healthcareWeight = Math.min(y / yearsInRetirement * 0.3, 0.3); // healthcare becomes up to 30% of expenses
      const lifestyleExpense = firstRetirementYearExpense * Math.pow(1 + lifestyleInflation * 0.5, y - 1);
      const healthcareExpense = firstRetirementYearExpense * healthcareWeight * Math.pow(1 + healthcareInflation, y - 1);
      const totalMonthlyExpense = lifestyleExpense + healthcareExpense;
      const monthlyIncome = monthlyPension + monthlyRental;
      const annualShortfall = (totalMonthlyExpense - monthlyIncome) * 12;
      const corpusNeededAtYear = annualShortfall / portfolioReturn; // simplified perpetuity model
      postRetirementYears.push({
        year: yearFromNow,
        age: futureAge,
        phase: "retirement" as const,
        monthlyPension,
        monthlyRental,
        monthlyExpense: Math.round(totalMonthlyExpense),
        annualShortfall: Math.round(Math.max(annualShortfall, 0)),
        corpusNeeded: Math.round(Math.max(corpusNeededAtYear, 0)),
      });
    }

    // Calculate total retirement corpus needed (at retirement date)
    // Using the 4% rule adjusted for India (3.5% withdrawal rate)
    const corpusNeeded = computeRetirementCorpusNeeded({
      currentMonthlyExpense,
      lifestyleInflationPct: Number(modelData.lifestyleInflation),
      yearsToRetirement,
      postRetirementExpensePercent: modelData.postRetirementExpensePercent ?? 70,
      monthlyPension,
      rentalIncomePostRetirement: monthlyRental,
      safeWithdrawalRate: 0.035,
    });
    const corpusGap = Math.max(corpusNeeded - Number(fProfile.totalAssets), 0);

    // Monthly SIP needed to bridge corpus gap using proper FV-of-annuity formula
    // FV = PMT * [((1+r)^n - 1) / r] * (1+r)  where r = monthly rate
    const yearsToGoal = yearsToRetirement;
    let monthlySavingsNeeded = 0;
    if (yearsToGoal > 0 && corpusGap > 0) {
      // First, subtract future value of existing assets growing at portfolio return
      const fvExistingAssets = Number(fProfile.totalAssets) * Math.pow(1 + portfolioReturn, yearsToGoal);
      const adjustedGap = Math.max(corpusNeeded - fvExistingAssets, 0);
      if (adjustedGap > 0) {
        const monthlyRate = portfolioReturn / 12;
        const n = yearsToGoal * 12;
        const annuityFactor = ((Math.pow(1 + monthlyRate, n) - 1) / monthlyRate) * (1 + monthlyRate);
        monthlySavingsNeeded = adjustedGap / annuityFactor;
      }
    }

    return {
      summary: {
        currentAge: age,
        retirementAge,
        yearsToRetirement,
        yearsInRetirement,
        lifeExpectancy: modelData.lifeExpectancy ?? 85,
        corpusNeeded: Math.round(corpusNeeded),
        currentAssets: Number(fProfile.totalAssets),
        corpusGap: Math.round(corpusGap),
        monthlySavingsNeeded: Math.round(monthlySavingsNeeded),
        monthlyPension,
        monthlyRentalIncome: monthlyRental,
        safeWithdrawalRate: 3.5,
      },
      preRetirement: preRetirementYears,
      postRetirement: postRetirementYears,
    };
  }),

  // Monte Carlo simulation — run N simulations with randomized returns
  monteCarlo: authedQuery
    .input(z.object({
      simulations: z.number().int().min(100).max(5000).default(1000),
    }).optional())
    .query(async ({ ctx, input }) => {
      const db = getDb();
      const uProfile = await db.query.userProfiles.findFirst({
        where: eq(userProfiles.userId, ctx.user.id),
      });
      const fProfile = await db.query.financialProfiles.findFirst({
        where: eq(financialProfiles.userId, ctx.user.id),
      });
      const model = await db.query.retirementModels.findFirst({
        where: eq(retirementModels.userId, ctx.user.id),
      });

      if (!uProfile || !fProfile) return null;

      const age = uProfile.age;
      const retirementAge = model?.retirementAge ?? 60;
      const yearsToRetirement = Math.max(retirementAge - age, 1);
      const currentAssets = Number(fProfile.totalAssets);
      const monthlyIncome = Number(fProfile.monthlyIncome);
      const monthlyExpenses = Number(fProfile.monthlyExpenses);
      const monthlySavings = Math.max(monthlyIncome - monthlyExpenses, 0);

      // Parameters for return distribution (mean, std dev)
      const meanReturn = 0.10; // 10% average annual return
      const stdDev = 0.15; // 15% annual volatility (Indian equity market historical)
      const inflationMean = 0.06;
      const inflationStd = 0.02;
      const numSims = input?.simulations ?? 1000;

      // Box-Muller transform for normal random numbers
      function normalRandom(mean: number, std: number): number {
        const u1 = Math.max(Math.random(), 1e-12);
        const u2 = Math.random();
        const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
        return mean + std * z;
      }

      // Run simulations
      const allPaths: number[][] = [];
      const finalCorpusValues: number[] = [];

      for (let sim = 0; sim < numSims; sim++) {
        let corpus = currentAssets;
        let annualSavings = monthlySavings * 12;
        const path: number[] = [corpus];

        for (let year = 1; year <= yearsToRetirement; year++) {
          const yearReturn = normalRandom(meanReturn, stdDev);
          const yearInflation = normalRandom(inflationMean, inflationStd);
          corpus = corpus * (1 + yearReturn) + annualSavings;
          annualSavings *= (1 + Math.min(yearInflation, 0.10)); // salary grows ~ inflation
          path.push(Math.round(corpus));
        }

        allPaths.push(path);
        finalCorpusValues.push(corpus);
      }

      // Calculate percentiles for each year
      const percentileData: Array<{
        year: number;
        age: number;
        p10: number;
        p25: number;
        p50: number;
        p75: number;
        p90: number;
      }> = [];

      for (let y = 0; y <= yearsToRetirement; y++) {
        const values = allPaths.map((p) => p[y]).sort((a, b) => a - b);
        percentileData.push({
          year: y,
          age: age + y,
          p10: Math.round(values[Math.floor(numSims * 0.10)]),
          p25: Math.round(values[Math.floor(numSims * 0.25)]),
          p50: Math.round(values[Math.floor(numSims * 0.50)]),
          p75: Math.round(values[Math.floor(numSims * 0.75)]),
          p90: Math.round(values[Math.floor(numSims * 0.90)]),
        });
      }

      // Final corpus stats
      finalCorpusValues.sort((a, b) => a - b);
      const corpusNeeded = computeRetirementCorpusNeeded({
        currentMonthlyExpense: Number(model?.currentMonthlyExpense ?? fProfile.monthlyExpenses ?? 0),
        lifestyleInflationPct: Number(model?.lifestyleInflation ?? 6),
        yearsToRetirement: Math.max(retirementAge - age, 0),
        postRetirementExpensePercent: model?.postRetirementExpensePercent ?? 70,
        monthlyPension: Number(model?.monthlyPension ?? 0),
        rentalIncomePostRetirement: Number(model?.rentalIncomePostRetirement ?? 0),
        safeWithdrawalRate: 0.035,
      });

      return {
        simulations: numSims,
        percentileData,
        corpusTarget: Math.round(corpusNeeded),
        finalCorpus: {
          p10: Math.round(finalCorpusValues[Math.floor(numSims * 0.10)]),
          p25: Math.round(finalCorpusValues[Math.floor(numSims * 0.25)]),
          p50: Math.round(finalCorpusValues[Math.floor(numSims * 0.50)]),
          p75: Math.round(finalCorpusValues[Math.floor(numSims * 0.75)]),
          p90: Math.round(finalCorpusValues[Math.floor(numSims * 0.90)]),
        },
        successRate: Math.round(
          (finalCorpusValues.filter((v) => v >= corpusNeeded).length / numSims) * 100
        ),
      };
    }),

  getMultiLocationPlan: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const [model, uProfile, fProfile, holdings, inrRates] = await Promise.all([
      db.query.retirementModels.findFirst({ where: eq(retirementModels.userId, ctx.user.id) }),
      db.query.userProfiles.findFirst({ where: eq(userProfiles.userId, ctx.user.id) }),
      db.query.financialProfiles.findFirst({ where: eq(financialProfiles.userId, ctx.user.id) }),
      db.query.assetHoldings.findMany({ where: eq(assetHoldings.userId, ctx.user.id) }),
      getINRRates(),
    ]);

    if (!uProfile || !fProfile) return null;

    const currentAge = uProfile.age;
    const retirementAge = model?.retirementAge ?? 60;
    const lifeExpectancy = model?.lifeExpectancy ?? 85;
    const holdingsSplit = summarizeExistingHoldingsSplit(
      holdings,
      Number(fProfile.totalAssets ?? 0),
    );
    const suggestedStreams = buildStreamsFromHoldings(holdings, inrRates);
    const fallbackMonthlySavings = Math.max(
      Number(fProfile.monthlyIncome) - Number(fProfile.monthlyExpenses),
      0,
    );
    const starterStreams =
      suggestedStreams.length > 0
        ? suggestedStreams
        : fallbackMonthlySavings > 0
          ? [
              {
                id: "stream-savings-1",
                name: "Monthly Retirement SIP (INR)",
                currency: "INR",
                monthlyAmount: Math.round(fallbackMonthlySavings),
                annualStepUpPct: 5,
                expectedReturnPct: 11,
              },
            ]
          : [];

    const savedReserves = model?.carveOutReserves;
    const savedPlan = model?.contributionPlan;
    const savedDestinations = model?.destinationScenarios;

    const isCustomized = Boolean(
      (savedReserves && savedReserves.length > 0) ||
        savedPlan ||
        (savedDestinations && savedDestinations.length > 0),
    );

    const carveOutReserves: RetirementReserve[] =
      savedReserves && savedReserves.length > 0
        ? savedReserves
        : DEFAULT_RETIREMENT_RESERVES.map((r) => ({ ...r }));

    const contributionPlan: ContributionPlanConfig = savedPlan ?? {
      inrDepreciationPct: 3.5,
      existingInrReturnPct: holdingsSplit.weightedInrReturnPct,
      existingForeignReturnPct: holdingsSplit.weightedForeignReturnPct,
      streams: starterStreams,
    };

    const destinationScenarios: RetirementDestination[] =
      savedDestinations && savedDestinations.length > 0
        ? savedDestinations
        : getDefaultDestinations(uProfile.residenceCountry);

    const analysis = runMultiLocationRetirementPlan({
      currentAge,
      retirementAge,
      lifeExpectancy,
      existingInrAssetsInr: holdingsSplit.existingInrAssetsInr,
      existingForeignAssetsInr: holdingsSplit.existingForeignAssetsInr,
      inrRates,
      contributionPlan,
      reserves: carveOutReserves,
      destinations: destinationScenarios,
    });

    return {
      currentAge,
      retirementAge,
      lifeExpectancy,
      residenceCountry: uProfile.residenceCountry,
      inrRates,
      isCustomized,
      holdingsSplit,
      suggestedStreams,
      carveOutReserves,
      contributionPlan,
      destinationScenarios,
      analysis,
    };
  }),

  saveMultiLocationPlan: authedQuery
    .input(
      z.object({
        retirementAge: z.number().int().min(40).max(75).optional(),
        lifeExpectancy: z.number().int().min(60).max(100).optional(),
        carveOutReserves: z.array(reserveSchema).max(12),
        contributionPlan: contributionPlanSchema,
        destinationScenarios: z.array(destinationSchema).min(1).max(4),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      await db.transaction(async (tx) => {
        const existing = await tx.query.retirementModels.findFirst({
          where: eq(retirementModels.userId, ctx.user.id),
        });
        const patch: {
          carveOutReserves: RetirementReserve[];
          contributionPlan: ContributionPlanConfig;
          destinationScenarios: RetirementDestination[];
          retirementAge?: number;
          lifeExpectancy?: number;
          updatedAt: Date;
        } = {
          carveOutReserves: input.carveOutReserves,
          contributionPlan: input.contributionPlan,
          destinationScenarios: input.destinationScenarios,
          ...(input.retirementAge !== undefined ? { retirementAge: input.retirementAge } : {}),
          ...(input.lifeExpectancy !== undefined ? { lifeExpectancy: input.lifeExpectancy } : {}),
          updatedAt: new Date(),
        };

        if (existing) {
          await tx
            .update(retirementModels)
            .set(patch)
            .where(eq(retirementModels.userId, ctx.user.id));
        } else {
          const fProfile = await tx.query.financialProfiles.findFirst({
            where: eq(financialProfiles.userId, ctx.user.id),
          });
          await tx.insert(retirementModels).values({
            userId: ctx.user.id,
            currentMonthlyExpense: String(fProfile?.monthlyExpenses ?? "0"),
            ...patch,
          });
        }
      });
      return { success: true as const };
    }),
});
