import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { cashFlowProjections, goals, financialProfiles, userProfiles, retirementModels } from "@db/schema";
import { eq } from "drizzle-orm";
import { enforceRateLimit, RateLimits } from "./lib/rate-limit";

export function calculateCashFlows(
  age: number,
  monthlyIncome: number,
  monthlyExpenses: number,
  totalAssets: number,
  totalLiabilities: number,
  planningHorizon: number,
  inflationScenario: string,
  goalList: Array<{ id: number; targetAmount: number; currentAmount: number; timelineYears: number; monthlyContribution: number; expectedReturn: number; name: string }>,
  retirementAge: number = 60,
  retirementOptions?: {
    postRetirementExpensePercent?: number;
    monthlyPension?: number;
    rentalIncomePostRetirement?: number;
  },
) {
  const inflationRates: Record<string, number> = {
    low: 0.04,
    moderate: 0.06,
    high: 0.08,
  };
  const inflation = inflationRates[inflationScenario] ?? 0.06;
  const incomeGrowth = 0.05;
  const defaultGrowthRate = 0.07;
  const projections = [];
  let currentNetWorth = totalAssets - totalLiabilities;
  const currentIncome = monthlyIncome * 12;
  const currentExpenses = monthlyExpenses * 12;
  const postRetExpenseRatio = (retirementOptions?.postRetirementExpensePercent ?? 70) / 100;
  const retirementRecurringIncome =
    ((retirementOptions?.monthlyPension ?? 0) +
      (retirementOptions?.rentalIncomePostRetirement ?? 0)) *
    12;

  for (let year = 1; year <= planningHorizon; year++) {
    const currentAge = age + year;
    let yearlyIncome = currentIncome * Math.pow(1 + incomeGrowth, year - 1);
    let yearlyExpenses = currentExpenses * Math.pow(1 + inflation, year - 1);

    if (currentAge >= retirementAge) {
      yearlyIncome =
        retirementRecurringIncome > 0 ? retirementRecurringIncome : yearlyIncome * 0.3;
      yearlyExpenses *= postRetExpenseRatio;
    }

    let totalGoalContribution = 0;
    let weightedReturnSum = 0;
    const goalContributions: Record<string, number> = {};

    for (const goal of goalList) {
      if (year <= goal.timelineYears) {
        const contribution = goal.monthlyContribution * 12;
        totalGoalContribution += contribution;
        // Key by goal id: names are user-entered and not unique, so
        // same-named goals would silently overwrite each other.
        goalContributions[String(goal.id)] = contribution;
        const rate = Number.isFinite(goal.expectedReturn) ? goal.expectedReturn / 100 : defaultGrowthRate;
        weightedReturnSum += contribution * rate;
      }
    }

    // Available cash before goal SIPs. Goal funding and additional investments
    // cannot invent money beyond this surplus.
    const available = yearlyIncome - yearlyExpenses;
    const fundedGoalContribution = Math.min(totalGoalContribution, Math.max(0, available));
    const leftoverAfterGoals = Math.max(0, available - fundedGoalContribution);
    const additionalInvestments = leftoverAfterGoals * 0.7;
    const investments = fundedGoalContribution + additionalInvestments;
    // Keep reporting the full planned goal load so negative savings shows a SIP shortfall.
    const savings = available - totalGoalContribution;

    const goalRate =
      fundedGoalContribution > 0 && totalGoalContribution > 0
        ? weightedReturnSum / totalGoalContribution
        : defaultGrowthRate;
    const totalCapital = Math.max(0, currentNetWorth) + fundedGoalContribution;
    const growthRate =
      fundedGoalContribution > 0 && totalCapital > 0
        ? (goalRate * fundedGoalContribution + defaultGrowthRate * Math.max(0, currentNetWorth)) /
          totalCapital
        : defaultGrowthRate;
    const investmentReturn = currentNetWorth > 0 ? currentNetWorth * growthRate : 0;
    const deficit = Math.min(0, available);
    currentNetWorth += investmentReturn + investments + deficit;

    projections.push({
      year,
      age: currentAge,
      income: Math.round(yearlyIncome),
      expenses: Math.round(yearlyExpenses),
      savings: Math.round(savings),
      investments: Math.round(investments),
      netWorth: Math.round(currentNetWorth),
      goalContributions,
    });
  }

  return projections;
}

export const cashFlowRouter = createRouter({
  /**
   * Regenerate and persist cash-flow projections.
   * Must be a mutation: this deletes and rewrites rows (never a GET/query).
   */
  generate: authedQuery.mutation(async ({ ctx }) => {
    enforceRateLimit(ctx, "cashflow:generate", RateLimits.mutation);

    const db = getDb();
    const profile = await db.query.financialProfiles.findFirst({
      where: eq(financialProfiles.userId, ctx.user.id),
    });
    const userProfile = await db.query.userProfiles.findFirst({
      where: eq(userProfiles.userId, ctx.user.id),
    });
    const goalList = await db.query.goals.findMany({
      where: eq(goals.userId, ctx.user.id),
    });
    const retirementModel = await db.query.retirementModels.findFirst({
      where: eq(retirementModels.userId, ctx.user.id),
    });

    if (!profile || !userProfile) {
      return null;
    }

    const age = userProfile.age ?? 30;
    const retirementAge = retirementModel?.retirementAge ?? 60;
    const monthlyIncome = Number(profile.monthlyIncome);
    const monthlyExpenses = Number(profile.monthlyExpenses);
    const totalAssets = Number(profile.totalAssets);
    const totalLiabilities = Number(profile.totalLiabilities);
    const planningHorizon = profile.planningHorizon ?? 30;
    const inflationScenario = profile.inflationScenario ?? "moderate";

    const formattedGoals = goalList.map((g) => ({
      id: g.id,
      targetAmount: Number(g.targetAmount),
      currentAmount: Number(g.currentAmount),
      timelineYears: g.timelineYears,
      monthlyContribution: Number(g.monthlyContribution),
      expectedReturn: Number(g.expectedReturn),
      name: g.name,
    }));

    const projections = calculateCashFlows(
      age,
      monthlyIncome,
      monthlyExpenses,
      totalAssets,
      totalLiabilities,
      planningHorizon,
      inflationScenario,
      formattedGoals,
      retirementAge,
      retirementModel
        ? {
            postRetirementExpensePercent:
              retirementModel.postRetirementExpensePercent ?? undefined,
            monthlyPension: Number(retirementModel.monthlyPension ?? 0),
            rentalIncomePostRetirement: Number(
              retirementModel.rentalIncomePostRetirement ?? 0,
            ),
          }
        : undefined,
    );

    const rows = projections.map((proj) => {
      // Sanitize goalContributions: ensure all keys are strings, all values are finite numbers
      const safeGoalContributions: Record<string, number> = {};
      for (const [key, val] of Object.entries(proj.goalContributions)) {
        const sanitizedKey = String(key).slice(0, 255);
        const numVal = Number(val);
        if (Number.isFinite(numVal)) {
          safeGoalContributions[sanitizedKey] = Math.round(numVal);
        }
      }
      return {
        userId: ctx.user.id,
        year: proj.year,
        age: proj.age,
        income: String(proj.income),
        expenses: String(proj.expenses),
        savings: String(proj.savings),
        investments: String(proj.investments),
        netWorth: String(proj.netWorth),
        goalContributions: safeGoalContributions,
      };
    });

    await db.transaction(async (tx) => {
      await tx.delete(cashFlowProjections).where(eq(cashFlowProjections.userId, ctx.user.id));

      if (rows.length > 0) {
        await tx.insert(cashFlowProjections).values(rows);
      }
    });

    return projections;
  }),

  get: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    return db.query.cashFlowProjections.findMany({
      where: eq(cashFlowProjections.userId, ctx.user.id),
      orderBy: (cashFlowProjections, { asc }) => [asc(cashFlowProjections.year)],
    });
  }),
});
