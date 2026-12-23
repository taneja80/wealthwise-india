import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import {
  userProfiles,
  financialProfiles,
  goals,
  cashFlowProjections,
  assetHoldings,
  investmentAllocations,
  taxProfiles,
  retirementModels,
  netWorthSnapshots,
  recurringTransactions,
  familyMembers,
  expenseBreakdown,
  nomineeRegistry,
} from "@db/schema";
import { eq } from "drizzle-orm";

const NUMERIC_LITERAL_RE = /^[+-]?\d+(\.\d+)?$/;
const CSV_FORMULA_PREFIX_RE = /^[\t\r ]*[=+\-@\t\r]/;

/**
 * Format and sanitize a single CSV cell per RFC 4180 while neutralizing
 * spreadsheet formula injection (CWE-1236) on non-numeric strings.
 */
export function sanitizeCsvCell(v: string | number | boolean | null | undefined): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number" || typeof v === "boolean") return String(v);

  let str = String(v);
  if (!NUMERIC_LITERAL_RE.test(str.trim()) && CSV_FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }

  if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsvRow(values: (string | number | boolean | null | undefined)[]): string {
  return values.map(sanitizeCsvCell).join(",");
}

function toCsv(headers: string[], rows: (string | number | boolean | null | undefined)[][]): string {
  return [toCsvRow(headers), ...rows.map(toCsvRow)].join("\n");
}

export const exportRouter = createRouter({
  /**
   * Export all financial data as CSV sections concatenated together.
   */
  allData: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const userId = ctx.user.id;

    // Fetch all data in parallel
    const [
      profile,
      fProfile,
      goalList,
      cashFlows,
      holdings,
      allocations,
      tax,
      retirement,
      snapshots,
      recurring,
      family,
      expenses,
      nominees,
    ] = await Promise.all([
      db.query.userProfiles.findFirst({ where: eq(userProfiles.userId, userId) }),
      db.query.financialProfiles.findFirst({ where: eq(financialProfiles.userId, userId) }),
      db.query.goals.findMany({ where: eq(goals.userId, userId) }),
      db.query.cashFlowProjections.findMany({
        where: eq(cashFlowProjections.userId, userId),
        orderBy: (cf, { asc }) => [asc(cf.year)],
      }),
      db.query.assetHoldings.findMany({ where: eq(assetHoldings.userId, userId) }),
      db.query.investmentAllocations.findMany({ where: eq(investmentAllocations.userId, userId) }),
      db.query.taxProfiles.findFirst({ where: eq(taxProfiles.userId, userId) }),
      db.query.retirementModels.findFirst({ where: eq(retirementModels.userId, userId) }),
      db.query.netWorthSnapshots.findMany({
        where: eq(netWorthSnapshots.userId, userId),
        orderBy: (s, { asc }) => [asc(s.date)],
      }),
      db.query.recurringTransactions.findMany({
        where: eq(recurringTransactions.userId, userId),
        orderBy: (r, { asc }) => [asc(r.dueDay)],
      }),
      db.query.familyMembers.findMany({
        where: eq(familyMembers.userId, userId),
        orderBy: (f, { asc }) => [asc(f.createdAt)],
      }),
      db.query.expenseBreakdown.findMany({
        where: eq(expenseBreakdown.userId, userId),
        orderBy: (e, { asc }) => [asc(e.month), asc(e.category)],
      }),
      db.query.nomineeRegistry.findMany({
        where: eq(nomineeRegistry.userId, userId),
        orderBy: (n, { asc }) => [asc(n.country), asc(n.institution)],
      }),
    ]);

    const sections: string[] = [];

    // --- User Profile ---
    if (profile) {
      sections.push("--- USER PROFILE ---");
      sections.push(
        toCsv(
          ["Age", "Profession", "Family Status", "Dependents", "City", "Residency Status", "Residence Country", "Display Currency"],
          [[
            profile.age,
            profile.profession,
            profile.familyStatus,
            profile.dependents,
            profile.city,
            profile.residencyStatus,
            profile.residenceCountry,
            profile.displayCurrency,
          ]],
        ),
      );
    }

    // --- Financial Profile ---
    if (fProfile) {
      sections.push("\n--- FINANCIAL PROFILE ---");
      sections.push(
        toCsv(
          [
            "Monthly Income",
            "Monthly Expenses",
            "Emergency Fund",
            "Total Assets",
            "Total Liabilities",
            "Equity",
            "Debt",
            "Real Estate",
            "Gold",
            "Other Assets",
            "Inflation Scenario",
            "Planning Horizon (yrs)",
          ],
          [
            [
              fProfile.monthlyIncome,
              fProfile.monthlyExpenses,
              fProfile.emergencyFund,
              fProfile.totalAssets,
              fProfile.totalLiabilities,
              fProfile.equityInvestments,
              fProfile.debtInvestments,
              fProfile.realEstate,
              fProfile.gold,
              fProfile.otherAssets,
              fProfile.inflationScenario,
              fProfile.planningHorizon,
            ],
          ],
        ),
      );
    }

    // --- Goals ---
    if (goalList.length > 0) {
      sections.push("\n--- GOALS ---");
      sections.push(
        toCsv(
          ["Name", "Category", "Target Amount", "Current Amount", "Timeline (yrs)", "Priority", "Monthly Contribution", "Expected Return (%)"],
          goalList.map((g) => [
            g.name,
            g.category,
            g.targetAmount,
            g.currentAmount,
            g.timelineYears,
            g.priority,
            g.monthlyContribution,
            g.expectedReturn,
          ]),
        ),
      );
    }

    // --- Asset Holdings ---
    if (holdings.length > 0) {
      sections.push("\n--- ASSET HOLDINGS ---");
      sections.push(
        toCsv(
          [
            "Asset Class",
            "Asset Class Label",
            "Instrument",
            "Current Value (INR)",
            "Currency",
            "Native Value",
            "Invested Amount (INR)",
            "Native Invested",
            "Platform",
            "Country",
            "Account Type",
            "TER (%)",
            "Monthly SIP (INR)",
            "Native Monthly SIP",
            "Expected Return (%)",
            "Risk Score",
            "Tax Treatment",
          ],
          holdings.map((h) => [
            h.assetClass,
            h.assetClassLabel,
            h.instrument,
            h.currentValue,
            h.currency,
            h.nativeCurrentValue,
            h.investedAmount,
            h.nativeInvestedAmount,
            h.platform,
            h.country,
            h.accountType,
            h.terPercent,
            h.monthlySip,
            h.nativeMonthlySip,
            h.expectedReturn,
            h.riskScore,
            h.taxTreatment,
          ]),
        ),
      );
    }

    // --- Net Worth History ---
    if (snapshots.length > 0) {
      sections.push("\n--- NET WORTH HISTORY ---");
      sections.push(
        toCsv(
          ["Date", "Total Assets", "Total Liabilities", "Net Worth"],
          snapshots.map((s) => [s.date, s.totalAssets, s.totalLiabilities, s.netWorth]),
        ),
      );
    }

    // --- Investment Allocations ---
    if (allocations.length > 0) {
      sections.push("\n--- INVESTMENT ALLOCATIONS ---");
      sections.push(
        toCsv(
          ["Goal ID", "Asset Class", "Allocation (%)", "Recommended Amount", "Expected Return (%)", "Risk Level"],
          allocations.map((a) => [
            a.goalId,
            a.assetClass,
            a.allocationPercent,
            a.recommendedAmount,
            a.expectedReturn,
            a.riskLevel,
          ]),
        ),
      );
    }

    // --- Cash Flow Projections ---
    if (cashFlows.length > 0) {
      sections.push("\n--- CASH FLOW PROJECTIONS ---");
      sections.push(
        toCsv(
          ["Year", "Age", "Income", "Expenses", "Savings", "Investments", "Net Worth"],
          cashFlows.map((cf) => [
            cf.year,
            cf.age,
            cf.income,
            cf.expenses,
            cf.savings,
            cf.investments,
            cf.netWorth,
          ]),
        ),
      );
    }

    // --- Tax Profile ---
    if (tax) {
      sections.push("\n--- TAX PROFILE ---");
      sections.push(
        toCsv(
          ["Regime", "80C", "80D Self", "80D Parents", "80CCD(1B)", "24(b)", "80E", "80G", "HRA", "LTA", "NPS", "PPF", "EPF", "Health Insurance", "Parents Senior Citizen"],
          [
            [
              tax.regime,
              tax.section80c,
              tax.section80dSelf,
              tax.section80dParents,
              tax.section80ccd1b,
              tax.section24b,
              tax.section80e,
              tax.section80g,
              tax.hraExemption,
              tax.ltaClaimed,
              tax.hasNps,
              tax.hasPpf,
              tax.hasEpf,
              tax.hasHealthInsurance,
              tax.parentsSeniorCitizen,
            ],
          ],
        ),
      );
    }

    // --- Retirement Model ---
    if (retirement) {
      sections.push("\n--- RETIREMENT MODEL ---");
      sections.push(
        toCsv(
          [
            "Retirement Age",
            "Monthly Expense",
            "Post-Retirement Expense %",
            "Healthcare Inflation %",
            "Lifestyle Inflation %",
            "Life Expectancy",
            "Desired Corpus",
            "Monthly Pension",
            "Rental Income",
          ],
          [
            [
              retirement.retirementAge,
              retirement.currentMonthlyExpense,
              retirement.postRetirementExpensePercent,
              retirement.healthcareInflation,
              retirement.lifestyleInflation,
              retirement.lifeExpectancy,
              retirement.desiredCorpus,
              retirement.monthlyPension,
              retirement.rentalIncomePostRetirement,
            ],
          ],
        ),
      );
      if (retirement.carveOutReserves && retirement.carveOutReserves.length > 0) {
        sections.push("\n--- RETIREMENT CARVE-OUT RESERVES ---");
        sections.push(
          toCsv(
            ["Name", "Category", "Amount Today (INR)", "Inflate To Retirement", "Inflation Rate (%)"],
            retirement.carveOutReserves.map((r) => [
              r.name,
              r.category,
              r.amountInr,
              r.inflateToRetirement,
              r.inflationRatePct,
            ]),
          ),
        );
      }
      if (retirement.destinationScenarios && retirement.destinationScenarios.length > 0) {
        sections.push("\n--- RETIREMENT DESTINATIONS ---");
        sections.push(
          toCsv(
            [
              "Destination",
              "Country",
              "Currency",
              "Housing Mode",
              "Monthly Living (Local)",
              "Monthly Rent (Local)",
              "Local CPI (%)",
              "Effective Tax (%)",
              "Yield (%)",
              "Capital Growth (%)",
              "Monthly Other Income (Local)",
            ],
            retirement.destinationScenarios.map((d) => [
              d.name,
              d.countryCode,
              d.currency,
              d.housingMode,
              d.monthlyLivingBudget,
              d.monthlyRentBudget,
              d.localInflationPct,
              d.effectiveTaxRatePct,
              d.portfolioYieldPct,
              d.capitalGrowthPct,
              d.monthlyOtherIncome,
            ]),
          ),
        );
      }
    }

    // --- Recurring Transactions ---
    if (recurring.length > 0) {
      sections.push("\n--- RECURRING TRANSACTIONS ---");
      sections.push(
        toCsv(
          ["Name", "Type", "Amount", "Frequency", "Due Day", "Start Date", "End Date", "Auto Pay", "Notes"],
          recurring.map((r) => [
            r.name,
            r.type,
            r.amount,
            r.frequency,
            r.dueDay,
            r.startDate,
            r.endDate,
            r.autoPay,
            r.notes,
          ]),
        ),
      );
    }

    // --- Family Members ---
    if (family.length > 0) {
      sections.push("\n--- FAMILY MEMBERS ---");
      sections.push(
        toCsv(
          ["Name", "Relation", "Age", "Monthly Income", "Monthly Expenses", "Total Assets", "Total Liabilities", "Notes"],
          family.map((f) => [
            f.name,
            f.relation,
            f.age,
            f.monthlyIncome,
            f.monthlyExpenses,
            f.totalAssets,
            f.totalLiabilities,
            f.notes,
          ]),
        ),
      );
    }

    // --- Expense Breakdown ---
    if (expenses.length > 0) {
      sections.push("\n--- EXPENSE BREAKDOWN ---");
      sections.push(
        toCsv(
          ["Month", "Category", "Amount", "Notes"],
          expenses.map((e) => [e.month, e.category, e.amount, e.notes]),
        ),
      );
    }

    // --- Estate & Nominee Registry ---
    if (nominees.length > 0) {
      sections.push("\n--- ESTATE & NOMINEE REGISTRY ---");
      sections.push(
        toCsv(
          ["Institution", "Account Type", "Country", "Nominee Name", "Relationship", "Share (%)", "Verified Date", "Notes"],
          nominees.map((n) => [
            n.institution,
            n.accountType,
            n.country,
            n.nomineeName,
            n.relationship,
            n.nomineeSharePct,
            n.verifiedAt,
            n.contactOrNotes,
          ]),
        ),
      );
    }

    return {
      csv: sections.join("\n"),
      filename: `wealthwise-export-${new Date().toISOString().slice(0, 10)}.csv`,
    };
  }),
});
