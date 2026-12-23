import { COUNTRY_LABELS, resolveAssetClassLabel } from "@contracts/constants";
import {
  computeCrossBorderGuardrails,
  computeLtcgHarvestingPlan,
} from "@contracts/portfolio-intelligence";
import type {
  ContributionPlanConfig,
  RetirementDestination,
  RetirementReserve,
} from "@contracts/retirement-planner";
import { computePortfolioAnalytics } from "./portfolio-analytics";

export type AdvisorProfileInput = {
  age: number;
  profession: string | null;
  familyStatus: string | null;
  dependents: number | null;
  residencyStatus?: string | null;
  residenceCountry?: string | null;
  displayCurrency?: string | null;
};

export type AdvisorFinancialInput = {
  monthlyIncome: string;
  monthlyExpenses: string;
  emergencyFund: string | null;
  totalAssets: string | null;
  totalLiabilities: string | null;
  inflationScenario: string | null;
  planningHorizon: number | null;
};

export type AdvisorGoalInput = {
  name: string;
  category: string;
  targetAmount: string;
  currentAmount: string | null;
  timelineYears: number;
  monthlyContribution: string | null;
  expectedReturn: string | null;
};

export type AdvisorHoldingInput = {
  id: number;
  assetClass: string;
  assetClassLabel?: string | null;
  instrument: string;
  currentValue: string;
  monthlySip: string | null;
  expectedReturn: string;
  taxTreatment?: string | null;
  currency?: string | null;
  investedAmount?: string | null;
  platform?: string | null;
  country?: string | null;
  accountType?: string | null;
  terPercent?: string | null;
  ticker?: string | null;
};

export type AdvisorRetirementInput = {
  retirementAge: number | null;
  lifeExpectancy: number | null;
  carveOutReserves?: RetirementReserve[] | null;
  contributionPlan?: ContributionPlanConfig | null;
  destinationScenarios?: RetirementDestination[] | null;
};

const RESIDENCY_LABELS: Record<string, string> = {
  resident: "Resident Indian (ROR)",
  nri: "Non-Resident Indian (NRI)",
  rnor: "Returning Indian (RNOR)",
  oci: "OCI / Global Citizen",
};

function formatDisplayEquiv(
  inrAmount: number,
  displayCurrency: string,
  inrRates?: Record<string, number>,
): string {
  const ccy = (displayCurrency || "INR").toUpperCase();
  if (ccy === "INR") return "";
  const fx = inrRates?.[ccy];
  if (!fx || fx <= 0) return "";
  const val = Math.round(inrAmount / fx);
  return ` (~${ccy} ${val.toLocaleString("en-US")})`;
}

export function buildAdvisorFinancialContext(opts: {
  profile?: AdvisorProfileInput | null;
  financial?: AdvisorFinancialInput | null;
  goals?: AdvisorGoalInput[];
  holdings?: AdvisorHoldingInput[];
  retirement?: AdvisorRetirementInput | null;
  inrRates?: Record<string, number>;
}): string {
  const { profile, financial, goals = [], holdings = [], retirement, inrRates } = opts;
  if (!profile && !financial && goals.length === 0 && holdings.length === 0 && !retirement) {
    return "";
  }

  const displayCurrency = (profile?.displayCurrency ?? "INR").toUpperCase();
  const residencyStatus = (profile?.residencyStatus ?? "resident").toLowerCase();
  const residenceCountry = (profile?.residenceCountry ?? "IN").toUpperCase();

  const parts: string[] = [
    "\n\n--- USER'S CROSS-BORDER FINANCIAL CONTEXT (reference real numbers below) ---",
  ];

  if (profile) {
    const residencyLabel = RESIDENCY_LABELS[residencyStatus] ?? residencyStatus;
    const countryLabel = COUNTRY_LABELS[residenceCountry] ?? residenceCountry;
    const fxNote =
      displayCurrency !== "INR" && inrRates?.[displayCurrency]
        ? ` (1 ${displayCurrency} ≈ ₹${inrRates[displayCurrency].toFixed(2)})`
        : "";
    parts.push(
      `Profile: ${profile.age} yrs, ${profile.profession ?? "unspecified"}, ${profile.familyStatus ?? "single"}, ${profile.dependents ?? 0} dependents. Residency: ${residencyLabel} residing in ${countryLabel}. Preferred Display Currency: ${displayCurrency}${fxNote}.`,
    );
  }

  if (financial) {
    const income = Number(financial.monthlyIncome);
    const expenses = Number(financial.monthlyExpenses);
    const netWorth = Number(financial.totalAssets ?? 0) - Number(financial.totalLiabilities ?? 0);
    const emergency = Number(financial.emergencyFund ?? 0);
    const emergencyMonths = expenses > 0 ? Math.round((emergency / expenses) * 10) / 10 : null;
    const savings = income - expenses;
    const savingsRate = income > 0 ? Math.round((savings / income) * 100) : 0;
    parts.push(
      `Cash Flow & Net Worth: Monthly income ₹${income.toLocaleString("en-IN")}${formatDisplayEquiv(income, displayCurrency, inrRates)}, expenses ₹${expenses.toLocaleString("en-IN")}, savings ₹${savings.toLocaleString("en-IN")}/mo (${savingsRate}%). Net worth ₹${netWorth.toLocaleString("en-IN")}${formatDisplayEquiv(netWorth, displayCurrency, inrRates)}. Emergency fund ₹${emergency.toLocaleString("en-IN")}${emergencyMonths !== null ? ` (${emergencyMonths} months cover)` : ""}. Horizon: ${financial.planningHorizon ?? 30} yrs.`,
    );
  }

  if (goals.length > 0) {
    const goalLines = goals.map((g) => {
      const target = Number(g.targetAmount);
      const current = Number(g.currentAmount ?? 0);
      const progress = target > 0 ? Math.round((current / target) * 100) : 0;
      return `  - ${g.name} (${g.category}): ₹${current.toLocaleString("en-IN")} / ₹${target.toLocaleString("en-IN")} (${progress}%), ${g.timelineYears}y, SIP ₹${Number(g.monthlyContribution ?? 0).toLocaleString("en-IN")}/mo`;
    });
    parts.push(`Goals (${goals.length}):\n${goalLines.join("\n")}`);
  }

  if (holdings.length > 0) {
    const totalValue = holdings.reduce((s, h) => s + Number(h.currentValue), 0);
    const totalSip = holdings.reduce((s, h) => s + Number(h.monthlySip ?? 0), 0);
    const byClass: Record<string, number> = {};
    for (const h of holdings) {
      const label = resolveAssetClassLabel(h.assetClass, h.assetClassLabel);
      byClass[label] = (byClass[label] ?? 0) + Number(h.currentValue);
    }
    const allocStr = Object.entries(byClass)
      .map(
        ([cls, val]) =>
          `${cls} ${totalValue > 0 ? Math.round((val / totalValue) * 100) : 0}% (₹${val.toLocaleString("en-IN")})`,
      )
      .join(", ");
    parts.push(
      `Portfolio (${holdings.length} holdings): Total ₹${totalValue.toLocaleString("en-IN")}${formatDisplayEquiv(totalValue, displayCurrency, inrRates)}, Monthly SIP ₹${totalSip.toLocaleString("en-IN")}. Mix: ${allocStr}.`,
    );

    const analytics = computePortfolioAnalytics(holdings);
    if (analytics.byCurrency.length > 0) {
      const ccyStr = analytics.byCurrency.map((c) => `${c.currency} ${c.pct}%`).join(", ");
      const countryStr = analytics.byCountry.map((c) => `${c.country} ${c.pct}%`).join(", ");
      parts.push(
        `Exposure & Repatriability: Currencies [${ccyStr}]; Countries [${countryStr}]; Repatriable (NRE+Offshore) ${analytics.repatriability.repatriablePct}%, India Domestic/NRO ${analytics.repatriability.indiaDomesticPct}%, Pension ${analytics.repatriability.lockedPensionPct}%.`,
      );
    }

    if (analytics.summary.totalInvestedInr > 0) {
      parts.push(
        `Cost Basis & Unrealized P&L (${analytics.summary.costBasisCoveragePct}% tracked): Invested ₹${analytics.summary.totalInvestedInr.toLocaleString("en-IN")}, Unrealized Gain ₹${analytics.summary.unrealizedGainInr.toLocaleString("en-IN")} (${analytics.summary.unrealizedGainPct}%).`,
      );
    } else {
      parts.push(`Cost Basis Coverage: 0% (invested amounts not yet entered on holdings).`);
    }

    if (analytics.fees.weightedTerPct !== null) {
      const highFeeList = analytics.fees.highFeeHoldings
        .slice(0, 4)
        .map((h) => `${h.instrument} (${h.terPercent}%)`)
        .join(", ");
      parts.push(
        `Fee Drag: Weighted TER ${analytics.fees.weightedTerPct}%, annual fee ₹${analytics.fees.annualFeeInr.toLocaleString("en-IN")}, est. 10y drag vs 0.15% benchmark ₹${analytics.fees.tenYearFeeDragInr.toLocaleString("en-IN")}${highFeeList ? `. High-fee holdings (>=1%): ${highFeeList}` : ""}.`,
      );
    }

    const ltcg = computeLtcgHarvestingPlan(holdings);
    if (ltcg.recommendedHarvestGainInr > 0 || ltcg.consolidationFindings.length > 0) {
      const findings = ltcg.consolidationFindings.map((f) => f.title).join("; ");
      parts.push(
        `India LTCG & Folio Hygiene: ₹${ltcg.recommendedHarvestGainInr.toLocaleString("en-IN")} harvestable under ₹1.25L tax-free exemption (~₹${ltcg.estimatedTaxSavedInr.toLocaleString("en-IN")} 12.5% LTCG saved)${findings ? `. Findings: ${findings}` : ""}.`,
      );
    }

    const crossBorder = computeCrossBorderGuardrails({
      residencyStatus,
      residenceCountry,
      holdings,
      inrRates: inrRates ?? { INR: 1, USD: 85 },
    });
    const activeWarnings = crossBorder.guardrails
      .filter((g) => g.severity === "critical" || g.severity === "warning")
      .map((g) => g.title);
    if (crossBorder.usEstateTax.exposedValueUsd > 0 || activeWarnings.length > 0) {
      parts.push(
        `Cross-Border Guardrails: US-situs exposure $${crossBorder.usEstateTax.exposedValueUsd.toLocaleString("en-US")} (vs $60,000 non-US estate tax cap)${activeWarnings.length > 0 ? `. Alerts: ${activeWarnings.join("; ")}` : ""}.`,
      );
    }
  }

  if (retirement) {
    const reserveList = retirement.carveOutReserves ?? [];
    const reserveTotal = reserveList.reduce((s, r) => s + Number(r.amountInr ?? 0), 0);
    const fxDep = retirement.contributionPlan?.inrDepreciationPct;
    const destLines = (retirement.destinationScenarios ?? []).map((d) => {
      const totalMonthlyLocal =
        d.monthlyLivingBudget + (d.housingMode === "renting" ? d.monthlyRentBudget : 0);
      return `${d.name} (${d.countryCode}/${d.currency}, ${d.housingMode}, ~${d.currency} ${totalMonthlyLocal.toLocaleString("en-US")}/mo budget, CPI ${d.localInflationPct}%, tax ${d.effectiveTaxRatePct}%)`;
    });
    const retSegments = [
      `Retire age ${retirement.retirementAge ?? 60}`,
      `life expectancy ${retirement.lifeExpectancy ?? 85}`,
    ];
    if (fxDep !== undefined) retSegments.push(`INR depreciation assumption ${fxDep}%/yr`);
    if (reserveTotal > 0) {
      retSegments.push(
        `${reserveList.length} carve-out reserves totaling ₹${reserveTotal.toLocaleString("en-IN")} today`,
      );
    }
    if (destLines.length > 0) {
      retSegments.push(`Target retirement locations: ${destLines.join("; ")}`);
    }
    parts.push(`Multi-Location Retirement Plan: ${retSegments.join(" | ")}.`);
  }

  parts.push("--- END CROSS-BORDER CONTEXT ---");
  return parts.join("\n");
}

export function buildAdvisorSystemPrompt(opts: {
  displayCurrency?: string | null;
  residencyStatus?: string | null;
  residenceCountry?: string | null;
  financialContext: string;
}): string {
  const ccy = (opts.displayCurrency ?? "INR").toUpperCase();
  const residency = (opts.residencyStatus ?? "resident").toLowerCase();
  const country = (opts.residenceCountry ?? "IN").toUpperCase();

  return `You are WealthWise, an institutional-grade personal finance and cross-border wealth advisor serving Resident Indians (ROR), NRIs, Returning Indians (RNOR), and globally mobile families.

Core advisory scope:
- Multi-currency portfolio construction, INR depreciation impact on hard-currency wealth, asset allocation, and Direct vs Regular expense ratio (TER) drag.
- Indian tax & compliance: Old vs New regime optimization, ₹1.25L/yr equity LTCG harvesting, PPF/EPF/NPS, and folio consolidation.
- Cross-border NRI / RNOR strategy: NRE vs NRO vs Offshore repatriability ($1M/FY NRO cap), FEMA resident-to-NRO/NRE redesignation, RNOR 2–3 FY offshore-gain tax window, US estate tax ($60,000 non-US situs threshold vs Irish-domiciled UCITS ETFs like VWRA/CSPX), and multi-location retirement 3-bucket reserves & SWR.

Communication rules:
- Tailor advice specifically to residency=${residency.toUpperCase()} (${country}) and quote primary numbers in ${ccy}${ccy !== "INR" ? " alongside INR or local retirement currency when comparing locations" : ""}.
- Ground recommendations in the user's actual numbers below whenever provided (reference exact currencies, cost basis P&L, TER %, harvestable gains, and retirement destinations).
- Be concise, structured (short bullet points), and under ~260 words. For cross-border tax or FEMA actions, include a brief reminder to confirm execution with a qualified CA or cross-border tax specialist.${opts.financialContext}`;
}
