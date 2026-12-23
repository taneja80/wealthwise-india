import { z } from "zod";
import { createRouter, authedQuery } from "./middleware";
import { ensureDbReady } from "./queries/connection";
import {
  localUsers,
  userProfiles,
  financialProfiles,
  goals,
  cashFlowProjections,
  investmentAllocations,
  assetHoldings,
  assetProjections,
  taxProfiles,
  retirementModels,
  chatMessages,
  recurringTransactions,
  familyMembers,
  expenseBreakdown,
  netWorthSnapshots,
  passwordResetTokens,
  actionChecklistItems,
  nomineeRegistry,
} from "@db/schema";
import { and, asc, desc, eq } from "drizzle-orm";
import { enforceRateLimit, RateLimits } from "./lib/rate-limit";
import { clearLocalAuthCookie } from "./local-auth-router";
import { jsonBackupSchema, nomineeInputSchema } from "./lib/backup-schema";

export const accountRouter = createRouter({
  /**
   * Delete the current user's account and all associated data.
   * Requires the user to confirm by typing "DELETE" as a safety measure.
   */
  deleteAccount: authedQuery
    .input(
      z.object({
        confirmation: z
          .string()
          .refine((v) => v === "DELETE", {
            message: 'You must type "DELETE" to confirm account deletion',
          }),
      }),
    )
    .mutation(async ({ ctx }) => {
      enforceRateLimit(ctx, "account-delete", RateLimits.auth);

      const db = await ensureDbReady();
      const userId = ctx.user.id;

      await db.transaction(async (tx) => {
        await tx.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, userId));
        await tx.delete(nomineeRegistry).where(eq(nomineeRegistry.userId, userId));
        await tx.delete(actionChecklistItems).where(eq(actionChecklistItems.userId, userId));
        await tx.delete(chatMessages).where(eq(chatMessages.userId, userId));
        await tx.delete(netWorthSnapshots).where(eq(netWorthSnapshots.userId, userId));
        await tx.delete(expenseBreakdown).where(eq(expenseBreakdown.userId, userId));
        await tx.delete(recurringTransactions).where(eq(recurringTransactions.userId, userId));
        await tx.delete(familyMembers).where(eq(familyMembers.userId, userId));
        await tx.delete(assetProjections).where(eq(assetProjections.userId, userId));
        await tx.delete(investmentAllocations).where(eq(investmentAllocations.userId, userId));
        await tx.delete(assetHoldings).where(eq(assetHoldings.userId, userId));
        await tx.delete(cashFlowProjections).where(eq(cashFlowProjections.userId, userId));
        await tx.delete(goals).where(eq(goals.userId, userId));
        await tx.delete(taxProfiles).where(eq(taxProfiles.userId, userId));
        await tx.delete(retirementModels).where(eq(retirementModels.userId, userId));
        await tx.delete(financialProfiles).where(eq(financialProfiles.userId, userId));
        await tx.delete(userProfiles).where(eq(userProfiles.userId, userId));
        await tx.delete(localUsers).where(eq(localUsers.id, userId));
      });

      clearLocalAuthCookie(ctx.resHeaders, ctx.req.headers);

      return { success: true };
    }),

  /**
   * Export full portable JSON backup of the authenticated user's profile, portfolio, plans & nominees.
   */
  exportJsonBackup: authedQuery.query(async ({ ctx }) => {
    const db = await ensureDbReady();
    const userId = ctx.user.id;

    const [
      uProfile,
      fProfile,
      goalList,
      holdings,
      tax,
      retirement,
      recurring,
      family,
      expenses,
      snapshots,
      checklist,
      nominees,
    ] = await Promise.all([
      db.query.userProfiles.findFirst({ where: eq(userProfiles.userId, userId) }),
      db.query.financialProfiles.findFirst({ where: eq(financialProfiles.userId, userId) }),
      db.query.goals.findMany({ where: eq(goals.userId, userId) }),
      db.query.assetHoldings.findMany({ where: eq(assetHoldings.userId, userId) }),
      db.query.taxProfiles.findFirst({ where: eq(taxProfiles.userId, userId) }),
      db.query.retirementModels.findFirst({ where: eq(retirementModels.userId, userId) }),
      db.query.recurringTransactions.findMany({ where: eq(recurringTransactions.userId, userId) }),
      db.query.familyMembers.findMany({ where: eq(familyMembers.userId, userId) }),
      db.query.expenseBreakdown.findMany({ where: eq(expenseBreakdown.userId, userId) }),
      db.query.netWorthSnapshots.findMany({ where: eq(netWorthSnapshots.userId, userId) }),
      db.query.actionChecklistItems.findMany({ where: eq(actionChecklistItems.userId, userId) }),
      db.query.nomineeRegistry.findMany({ where: eq(nomineeRegistry.userId, userId) }),
    ]);

    const exportedAt = new Date().toISOString();

    const payload = {
      version: 1 as const,
      app: "wealthwise-india" as const,
      exportedAt,
      backup: {
        userProfile: uProfile
          ? {
              age: uProfile.age,
              profession: uProfile.profession,
              familyStatus: uProfile.familyStatus,
              dependents: uProfile.dependents,
              city: uProfile.city,
              residencyStatus: uProfile.residencyStatus,
              residenceCountry: uProfile.residenceCountry,
              displayCurrency: uProfile.displayCurrency,
            }
          : null,
        financialProfile: fProfile
          ? {
              monthlyIncome: fProfile.monthlyIncome,
              monthlyExpenses: fProfile.monthlyExpenses,
              emergencyFund: fProfile.emergencyFund,
              totalAssets: fProfile.totalAssets,
              totalLiabilities: fProfile.totalLiabilities,
              equityInvestments: fProfile.equityInvestments,
              debtInvestments: fProfile.debtInvestments,
              realEstate: fProfile.realEstate,
              gold: fProfile.gold,
              otherAssets: fProfile.otherAssets,
              inflationScenario: fProfile.inflationScenario,
              planningHorizon: fProfile.planningHorizon,
              currencyEntries: fProfile.currencyEntries ?? null,
            }
          : null,
        goals: goalList.map((g) => ({
          name: g.name,
          category: g.category,
          targetAmount: g.targetAmount,
          currentAmount: g.currentAmount,
          timelineYears: g.timelineYears,
          priority: g.priority,
          description: g.description,
          monthlyContribution: g.monthlyContribution,
          expectedReturn: g.expectedReturn,
        })),
        assetHoldings: holdings.map((h) => ({
          assetClass: h.assetClass,
          assetClassLabel: h.assetClassLabel ?? null,
          instrument: h.instrument,
          currentValue: h.currentValue,
          monthlySip: h.monthlySip,
          nativeMonthlySip: h.nativeMonthlySip ?? null,
          expectedReturn: h.expectedReturn,
          riskScore: h.riskScore,
          taxTreatment: h.taxTreatment,
          schemeCode: h.schemeCode,
          units: h.units,
          navDate: h.navDate,
          ticker: h.ticker,
          lastPrice: h.lastPrice,
          priceCurrency: h.priceCurrency,
          priceDate: h.priceDate,
          currency: h.currency,
          nativeCurrentValue: h.nativeCurrentValue,
          investedAmount: h.investedAmount,
          nativeInvestedAmount: h.nativeInvestedAmount,
          platform: h.platform,
          country: h.country,
          accountType: h.accountType,
          terPercent: h.terPercent,
        })),
        taxProfile: tax
          ? {
              regime: tax.regime,
              section80c: tax.section80c,
              section80dSelf: tax.section80dSelf,
              section80dParents: tax.section80dParents,
              section80ccd1b: tax.section80ccd1b,
              section24b: tax.section24b,
              section80e: tax.section80e,
              section80g: tax.section80g,
              hraExemption: tax.hraExemption,
              ltaClaimed: tax.ltaClaimed,
              hasNps: tax.hasNps,
              hasPpf: tax.hasPpf,
              hasEpf: tax.hasEpf,
              hasHealthInsurance: tax.hasHealthInsurance,
              parentsSeniorCitizen: tax.parentsSeniorCitizen,
            }
          : null,
        retirementModel: retirement
          ? {
              retirementAge: retirement.retirementAge,
              currentMonthlyExpense: retirement.currentMonthlyExpense,
              postRetirementExpensePercent: retirement.postRetirementExpensePercent,
              healthcareInflation: retirement.healthcareInflation,
              lifestyleInflation: retirement.lifestyleInflation,
              lifeExpectancy: retirement.lifeExpectancy,
              desiredCorpus: retirement.desiredCorpus,
              monthlyPension: retirement.monthlyPension,
              rentalIncomePostRetirement: retirement.rentalIncomePostRetirement,
              carveOutReserves: retirement.carveOutReserves,
              contributionPlan: retirement.contributionPlan,
              destinationScenarios: retirement.destinationScenarios,
            }
          : null,
        recurringTransactions: recurring.map((r) => ({
          name: r.name,
          type: r.type,
          amount: r.amount,
          frequency: r.frequency,
          dueDay: r.dueDay,
          startDate: r.startDate,
          endDate: r.endDate,
          autoPay: r.autoPay,
          notes: r.notes,
        })),
        familyMembers: family.map((f) => ({
          name: f.name,
          relation: f.relation,
          age: f.age,
          monthlyIncome: f.monthlyIncome,
          monthlyExpenses: f.monthlyExpenses,
          totalAssets: f.totalAssets,
          totalLiabilities: f.totalLiabilities,
          notes: f.notes,
        })),
        expenseBreakdown: expenses.map((e) => ({
          category: e.category,
          amount: e.amount,
          month: e.month,
          notes: e.notes,
        })),
        netWorthSnapshots: snapshots.map((s) => ({
          date: s.date,
          totalAssets: s.totalAssets,
          totalLiabilities: s.totalLiabilities,
          netWorth: s.netWorth,
          breakdown: s.breakdown,
        })),
        actionChecklistItems: checklist.map((c) => ({
          itemKey: c.itemKey,
          title: c.title,
          category: c.category,
          priority: c.priority,
          completed: c.completed,
          notes: c.notes,
        })),
        nomineeRegistry: nominees.map((n) => ({
          institution: n.institution,
          accountType: n.accountType,
          country: n.country,
          nomineeName: n.nomineeName,
          relationship: n.relationship,
          nomineeSharePct: n.nomineeSharePct,
          contactOrNotes: n.contactOrNotes,
          verifiedAt: n.verifiedAt,
        })),
      },
    };

    return {
      ...payload,
      filename: `wealthwise-backup-${exportedAt.slice(0, 10)}.json`,
    };
  }),

  /**
   * Atomically restore the current user's financial domain data from a validated JSON backup.
   */
  restoreJsonBackup: authedQuery
    .input(jsonBackupSchema)
    .mutation(async ({ ctx, input }) => {
      enforceRateLimit(ctx, "account-restore", RateLimits.mutation);
      const db = await ensureDbReady();
      const userId = ctx.user.id;
      const b = input.backup;

      await db.transaction(async (tx) => {
        // Clear existing domain tables in safe order (never touches localUsers or reset tokens)
        await tx.delete(nomineeRegistry).where(eq(nomineeRegistry.userId, userId));
        await tx.delete(actionChecklistItems).where(eq(actionChecklistItems.userId, userId));
        await tx.delete(netWorthSnapshots).where(eq(netWorthSnapshots.userId, userId));
        await tx.delete(expenseBreakdown).where(eq(expenseBreakdown.userId, userId));
        await tx.delete(recurringTransactions).where(eq(recurringTransactions.userId, userId));
        await tx.delete(familyMembers).where(eq(familyMembers.userId, userId));
        await tx.delete(assetProjections).where(eq(assetProjections.userId, userId));
        await tx.delete(investmentAllocations).where(eq(investmentAllocations.userId, userId));
        await tx.delete(assetHoldings).where(eq(assetHoldings.userId, userId));
        await tx.delete(cashFlowProjections).where(eq(cashFlowProjections.userId, userId));
        await tx.delete(goals).where(eq(goals.userId, userId));
        await tx.delete(taxProfiles).where(eq(taxProfiles.userId, userId));
        await tx.delete(retirementModels).where(eq(retirementModels.userId, userId));
        await tx.delete(financialProfiles).where(eq(financialProfiles.userId, userId));
        await tx.delete(userProfiles).where(eq(userProfiles.userId, userId));

        if (b.userProfile) {
          await tx.insert(userProfiles).values({
            userId,
            age: b.userProfile.age,
            profession: b.userProfile.profession ?? null,
            familyStatus: b.userProfile.familyStatus ?? "single",
            dependents: b.userProfile.dependents ?? 0,
            city: b.userProfile.city ?? null,
            residencyStatus: b.userProfile.residencyStatus ?? "resident",
            residenceCountry: b.userProfile.residenceCountry ?? "IN",
            displayCurrency: b.userProfile.displayCurrency ?? "INR",
          });
        }

        if (b.financialProfile) {
          await tx.insert(financialProfiles).values({
            userId,
            monthlyIncome: b.financialProfile.monthlyIncome,
            monthlyExpenses: b.financialProfile.monthlyExpenses,
            emergencyFund: b.financialProfile.emergencyFund ?? "0",
            totalAssets: b.financialProfile.totalAssets ?? "0",
            totalLiabilities: b.financialProfile.totalLiabilities ?? "0",
            equityInvestments: b.financialProfile.equityInvestments ?? "0",
            debtInvestments: b.financialProfile.debtInvestments ?? "0",
            realEstate: b.financialProfile.realEstate ?? "0",
            gold: b.financialProfile.gold ?? "0",
            otherAssets: b.financialProfile.otherAssets ?? "0",
            inflationScenario: b.financialProfile.inflationScenario ?? "moderate",
            planningHorizon: b.financialProfile.planningHorizon ?? 30,
            currencyEntries: b.financialProfile.currencyEntries ?? null,
          });
        }

        if (b.goals.length > 0) {
          await tx.insert(goals).values(
            b.goals.map((g) => ({
              userId,
              name: g.name,
              category: g.category,
              targetAmount: g.targetAmount,
              currentAmount: g.currentAmount ?? "0",
              timelineYears: g.timelineYears,
              priority: g.priority ?? "medium",
              description: g.description ?? null,
              monthlyContribution: g.monthlyContribution ?? "0",
              expectedReturn: g.expectedReturn ?? "8.00",
            })),
          );
        }

        if (b.assetHoldings.length > 0) {
          await tx.insert(assetHoldings).values(
            b.assetHoldings.map((h) => ({
              userId,
              assetClass: h.assetClass,
              assetClassLabel: h.assetClassLabel ?? null,
              instrument: h.instrument,
              currentValue: h.currentValue,
              monthlySip: h.monthlySip ?? "0",
              nativeMonthlySip: h.nativeMonthlySip ?? null,
              expectedReturn: h.expectedReturn,
              riskScore: h.riskScore ?? "5.00",
              taxTreatment: h.taxTreatment ?? "equity_ltcg",
              schemeCode: h.schemeCode ?? null,
              units: h.units ?? null,
              navDate: h.navDate ?? null,
              ticker: h.ticker ?? null,
              lastPrice: h.lastPrice ?? null,
              priceCurrency: h.priceCurrency ?? null,
              priceDate: h.priceDate ?? null,
              currency: h.currency ?? "INR",
              nativeCurrentValue: h.nativeCurrentValue ?? h.currentValue,
              investedAmount: h.investedAmount ?? null,
              nativeInvestedAmount: h.nativeInvestedAmount ?? null,
              platform: h.platform ?? null,
              country: h.country ?? "IN",
              accountType: h.accountType ?? "resident",
              terPercent: h.terPercent ?? null,
            })),
          );
        }

        if (b.taxProfile) {
          await tx.insert(taxProfiles).values({
            userId,
            regime: b.taxProfile.regime ?? "old",
            section80c: b.taxProfile.section80c ?? "0",
            section80dSelf: b.taxProfile.section80dSelf ?? "0",
            section80dParents: b.taxProfile.section80dParents ?? "0",
            section80ccd1b: b.taxProfile.section80ccd1b ?? "0",
            section24b: b.taxProfile.section24b ?? "0",
            section80e: b.taxProfile.section80e ?? "0",
            section80g: b.taxProfile.section80g ?? "0",
            hraExemption: b.taxProfile.hraExemption ?? "0",
            ltaClaimed: b.taxProfile.ltaClaimed ?? false,
            hasNps: b.taxProfile.hasNps ?? false,
            hasPpf: b.taxProfile.hasPpf ?? false,
            hasEpf: b.taxProfile.hasEpf ?? false,
            hasHealthInsurance: b.taxProfile.hasHealthInsurance ?? false,
            parentsSeniorCitizen: b.taxProfile.parentsSeniorCitizen ?? false,
          });
        }

        if (b.retirementModel) {
          await tx.insert(retirementModels).values({
            userId,
            retirementAge: b.retirementModel.retirementAge ?? 60,
            currentMonthlyExpense: b.retirementModel.currentMonthlyExpense ?? "0",
            postRetirementExpensePercent: b.retirementModel.postRetirementExpensePercent ?? 70,
            healthcareInflation: b.retirementModel.healthcareInflation ?? "10.00",
            lifestyleInflation: b.retirementModel.lifestyleInflation ?? "6.00",
            lifeExpectancy: b.retirementModel.lifeExpectancy ?? 85,
            desiredCorpus: b.retirementModel.desiredCorpus ?? "0",
            monthlyPension: b.retirementModel.monthlyPension ?? "0",
            rentalIncomePostRetirement: b.retirementModel.rentalIncomePostRetirement ?? "0",
            carveOutReserves: b.retirementModel.carveOutReserves ?? null,
            contributionPlan: b.retirementModel.contributionPlan ?? null,
            destinationScenarios: b.retirementModel.destinationScenarios ?? null,
          });
        }

        if (b.recurringTransactions.length > 0) {
          await tx.insert(recurringTransactions).values(
            b.recurringTransactions.map((r) => ({
              userId,
              name: r.name,
              type: r.type,
              amount: r.amount,
              frequency: r.frequency,
              dueDay: r.dueDay,
              startDate: r.startDate,
              endDate: r.endDate ?? null,
              autoPay: r.autoPay ?? false,
              notes: r.notes ?? null,
            })),
          );
        }

        if (b.familyMembers.length > 0) {
          await tx.insert(familyMembers).values(
            b.familyMembers.map((f) => ({
              userId,
              name: f.name,
              relation: f.relation,
              age: f.age ?? null,
              monthlyIncome: f.monthlyIncome ?? "0",
              monthlyExpenses: f.monthlyExpenses ?? "0",
              totalAssets: f.totalAssets ?? "0",
              totalLiabilities: f.totalLiabilities ?? "0",
              notes: f.notes ?? null,
            })),
          );
        }

        if (b.expenseBreakdown.length > 0) {
          await tx.insert(expenseBreakdown).values(
            b.expenseBreakdown.map((e) => ({
              userId,
              category: e.category,
              amount: e.amount,
              month: e.month,
              notes: e.notes ?? null,
            })),
          );
        }

        if (b.netWorthSnapshots.length > 0) {
          await tx.insert(netWorthSnapshots).values(
            b.netWorthSnapshots.map((s) => ({
              userId,
              date: s.date,
              totalAssets: s.totalAssets,
              totalLiabilities: s.totalLiabilities,
              netWorth: s.netWorth,
              breakdown: s.breakdown ?? null,
            })),
          );
        }

        if (b.actionChecklistItems.length > 0) {
          await tx.insert(actionChecklistItems).values(
            b.actionChecklistItems.map((c) => ({
              userId,
              itemKey: c.itemKey ?? null,
              title: c.title,
              category: c.category,
              priority: c.priority,
              completed: c.completed,
              completedAt: c.completed ? new Date() : null,
              notes: c.notes ?? null,
            })),
          );
        }

        if (b.nomineeRegistry.length > 0) {
          await tx.insert(nomineeRegistry).values(
            b.nomineeRegistry.map((n) => ({
              userId,
              institution: n.institution,
              accountType: n.accountType,
              country: n.country,
              nomineeName: n.nomineeName,
              relationship: n.relationship ?? null,
              nomineeSharePct: n.nomineeSharePct,
              contactOrNotes: n.contactOrNotes ?? null,
              verifiedAt: n.verifiedAt ?? null,
            })),
          );
        }
      });

      return {
        success: true as const,
        counts: {
          goals: b.goals.length,
          holdings: b.assetHoldings.length,
          nominees: b.nomineeRegistry.length,
        },
      };
    }),

  // ---- Estate & Nominee Registry ----
  listNominees: authedQuery.query(async ({ ctx }) => {
    const db = await ensureDbReady();
    return db.query.nomineeRegistry.findMany({
      where: eq(nomineeRegistry.userId, ctx.user.id),
      orderBy: [asc(nomineeRegistry.country), desc(nomineeRegistry.createdAt)],
    });
  }),

  upsertNominee: authedQuery
    .input(nomineeInputSchema)
    .mutation(async ({ ctx, input }) => {
      const db = await ensureDbReady();
      const values = {
        institution: input.institution,
        accountType: input.accountType,
        country: input.country.toUpperCase(),
        nomineeName: input.nomineeName,
        relationship: input.relationship ?? null,
        nomineeSharePct: input.nomineeSharePct,
        contactOrNotes: input.contactOrNotes ?? null,
        verifiedAt: input.verifiedAt ?? null,
        updatedAt: new Date(),
      };

      if (input.id) {
        const [updated] = await db
          .update(nomineeRegistry)
          .set(values)
          .where(and(eq(nomineeRegistry.id, input.id), eq(nomineeRegistry.userId, ctx.user.id)))
          .returning();
        return updated ?? null;
      }

      const [inserted] = await db
        .insert(nomineeRegistry)
        .values({ ...values, userId: ctx.user.id })
        .returning();
      return inserted;
    }),

  deleteNominee: authedQuery
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const db = await ensureDbReady();
      await db
        .delete(nomineeRegistry)
        .where(and(eq(nomineeRegistry.id, input.id), eq(nomineeRegistry.userId, ctx.user.id)));
      return { success: true as const };
    }),
});
