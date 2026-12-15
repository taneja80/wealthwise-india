import { z } from "zod";
import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { chatMessages, userProfiles, financialProfiles, goals as goalsTable, assetHoldings, retirementModels } from "@db/schema";
import { eq, sql } from "drizzle-orm";
import { enforceRateLimit, RateLimits } from "./lib/rate-limit";
import { generateChatCompletion } from "./lib/llm";
import { computePortfolioAnalytics } from "./lib/portfolio-analytics";
import { computeCrossBorderGuardrails, computeLtcgHarvestingPlan } from "@contracts/portfolio-intelligence";
import { getINRRates } from "./currency-router";

function buildFinancialContext(
  profile: {
    age: number;
    profession: string | null;
    familyStatus: string | null;
    dependents: number | null;
    residencyStatus?: string | null;
    residenceCountry?: string | null;
    displayCurrency?: string | null;
  } | undefined,
  financial: { monthlyIncome: string; monthlyExpenses: string; emergencyFund: string | null; totalAssets: string | null; totalLiabilities: string | null; inflationScenario: string | null; planningHorizon: number | null } | undefined,
  userGoals: Array<{ name: string; category: string; targetAmount: string; currentAmount: string | null; timelineYears: number; monthlyContribution: string | null; expectedReturn: string | null }>,
  holdings: Array<{
    id: number;
    assetClass: string;
    instrument: string;
    currentValue: string;
    monthlySip: string | null;
    expectedReturn: string;
    currency?: string | null;
    investedAmount?: string | null;
    platform?: string | null;
    country?: string | null;
    accountType?: string | null;
    terPercent?: string | null;
    ticker?: string | null;
  }>,
  retirement?: {
    retirementAge: number | null;
    lifeExpectancy: number | null;
    carveOutReserves?: Array<{ name: string; amountInr: number }> | null;
    destinationScenarios?: Array<{ name: string; currency: string; housingMode: string }> | null;
  } | null,
  inrRates?: Record<string, number>,
): string {
  if (!profile && !financial && userGoals.length === 0 && holdings.length === 0 && !retirement) {
    return "";
  }

  const parts: string[] = ["\n\n--- USER'S FINANCIAL CONTEXT (use this to personalize advice) ---"];

  if (profile) {
    const residency = profile.residencyStatus ? `, residency: ${profile.residencyStatus} (${profile.residenceCountry ?? "IN"})` : "";
    const disp = profile.displayCurrency ? `, preferred currency: ${profile.displayCurrency}` : "";
    parts.push(`Profile: ${profile.age} years old, ${profile.profession ?? "not specified"}, ${profile.familyStatus ?? "single"}, ${profile.dependents ?? 0} dependents${residency}${disp}.`);
  }

  if (financial) {
    const income = Number(financial.monthlyIncome);
    const expenses = Number(financial.monthlyExpenses);
    const netWorth = Number(financial.totalAssets ?? 0) - Number(financial.totalLiabilities ?? 0);
    const savings = income - expenses;
    parts.push(`Finances: ₹${income.toLocaleString("en-IN")}/mo income, ₹${expenses.toLocaleString("en-IN")}/mo expenses, ₹${savings.toLocaleString("en-IN")}/mo savings (${income > 0 ? Math.round((savings / income) * 100) : 0}% rate). Net worth: ₹${netWorth.toLocaleString("en-IN")}. Emergency fund: ₹${Number(financial.emergencyFund ?? 0).toLocaleString("en-IN")}. Inflation assumption: ${financial.inflationScenario ?? "moderate"}. Planning horizon: ${financial.planningHorizon ?? 30} years.`);
  }

  if (userGoals.length > 0) {
    const goalLines = userGoals.map((g) => {
      const progress = Number(g.targetAmount) > 0 ? Math.round((Number(g.currentAmount ?? 0) / Number(g.targetAmount)) * 100) : 0;
      return `  - ${g.name} (${g.category}): ₹${Number(g.currentAmount ?? 0).toLocaleString("en-IN")} / ₹${Number(g.targetAmount).toLocaleString("en-IN")} (${progress}%), ${g.timelineYears}y, SIP ₹${Number(g.monthlyContribution ?? 0).toLocaleString("en-IN")}/mo`;
    });
    parts.push(`Goals (${userGoals.length}):\n${goalLines.join("\n")}`);
  }

  if (holdings.length > 0) {
    const totalValue = holdings.reduce((s, h) => s + Number(h.currentValue), 0);
    const totalSip = holdings.reduce((s, h) => s + Number(h.monthlySip ?? 0), 0);
    const byClass: Record<string, number> = {};
    for (const h of holdings) {
      byClass[h.assetClass] = (byClass[h.assetClass] ?? 0) + Number(h.currentValue);
    }
    const allocStr = Object.entries(byClass)
      .map(([cls, val]) => `${cls}: ₹${val.toLocaleString("en-IN")} (${totalValue > 0 ? Math.round((val / totalValue) * 100) : 0}%)`)
      .join(", ");
    parts.push(`Portfolio: ₹${totalValue.toLocaleString("en-IN")} total, ₹${totalSip.toLocaleString("en-IN")}/mo SIP. Allocation: ${allocStr}. ${holdings.length} holdings.`);
    const analytics = computePortfolioAnalytics(holdings);
    if (analytics.byCurrency.length > 0) {
      const ccyStr = analytics.byCurrency.map((c) => `${c.currency} ${c.pct}%`).join(", ");
      parts.push(`Currency exposure: ${ccyStr}. Repatriable: ${analytics.repatriability.repatriablePct}%, India Domestic: ${analytics.repatriability.indiaDomesticPct}%, Pension: ${analytics.repatriability.lockedPensionPct}%.`);
    }
    if (analytics.summary.totalInvestedInr > 0) {
      parts.push(`Cost basis tracked (${analytics.summary.costBasisCoveragePct}% of holdings): Unrealized P&L ₹${analytics.summary.unrealizedGainInr.toLocaleString("en-IN")} (${analytics.summary.unrealizedGainPct}%).`);
    }
    if (analytics.fees.weightedTerPct !== null) {
      parts.push(`Weighted TER: ${analytics.fees.weightedTerPct}% (${analytics.fees.highFeeHoldings.length} high-fee >=1% holdings, est. 10y fee drag ₹${analytics.fees.tenYearFeeDragInr.toLocaleString("en-IN")}).`);
    }
    const ltcg = computeLtcgHarvestingPlan(holdings);
    if (ltcg.recommendedHarvestGainInr > 0) {
      parts.push(`India ₹1.25L LTCG harvesting: ₹${ltcg.recommendedHarvestGainInr.toLocaleString("en-IN")} tax-free gain harvestable (~₹${ltcg.estimatedTaxSavedInr.toLocaleString("en-IN")} tax saved).`);
    }
    const crossBorder = computeCrossBorderGuardrails({
      residencyStatus: profile?.residencyStatus ?? "resident",
      residenceCountry: profile?.residenceCountry ?? "IN",
      holdings,
      inrRates: inrRates ?? { INR: 1, USD: 85 },
    });
    if (crossBorder.usEstateTax.exceedsThreshold) {
      parts.push(`ALERT: Direct US-situs holdings ~$${crossBorder.usEstateTax.exposedValueUsd.toLocaleString("en-US")} exceed the $60,000 non-US estate tax limit (consider Irish UCITS).`);
    }
  }

  if (retirement) {
    const reserveSum = (retirement.carveOutReserves ?? []).reduce((s, r) => s + Number(r.amountInr ?? 0), 0);
    const destStr = (retirement.destinationScenarios ?? [])
      .map((d) => `${d.name} (${d.currency}, ${d.housingMode})`)
      .join(", ");
    const retParts = [
      `retire age ${retirement.retirementAge ?? 60}`,
      `life expectancy ${retirement.lifeExpectancy ?? 85}`,
    ];
    if (reserveSum > 0) retParts.push(`carve-out reserves ₹${reserveSum.toLocaleString("en-IN")} (today's terms)`);
    if (destStr) retParts.push(`target destinations: ${destStr}`);
    parts.push(`Retirement plan: ${retParts.join("; ")}.`);
  }

  parts.push("--- END CONTEXT ---");
  return parts.join("\n");
}

export const chatRouter = createRouter({
  getHistory: authedQuery
    .input(
      z.object({
        limit: z.number().int().min(1).max(100).default(50),
        offset: z.number().int().min(0).default(0),
      }).default({ limit: 50, offset: 0 }),
    )
    .query(async ({ ctx, input }) => {
      const db = getDb();

      // Get total count for pagination metadata
      const countResult = await db
        .select({ count: sql<number>`count(*)` })
        .from(chatMessages)
        .where(eq(chatMessages.userId, ctx.user.id));
      const total = Number(countResult[0]?.count ?? 0);

      const messages = await db.query.chatMessages.findMany({
        where: eq(chatMessages.userId, ctx.user.id),
        orderBy: (chatMessages, { desc }) => [desc(chatMessages.createdAt), desc(chatMessages.id)],
        limit: input.limit,
        offset: input.offset,
      });

      return {
        messages: messages.reverse(),
        total,
        hasMore: input.offset + input.limit < total,
      };
    }),

  clear: authedQuery.mutation(async ({ ctx }) => {
    const db = getDb();
    await db.delete(chatMessages).where(eq(chatMessages.userId, ctx.user.id));
    return { success: true as const };
  }),

  send: authedQuery
    .input(z.object({ message: z.string().min(1).max(2000) }))
    .mutation(async ({ ctx, input }) => {
      // Rate limit chat messages
      enforceRateLimit(ctx, "chat", RateLimits.chat);

      const db = getDb();
      const history = await db.query.chatMessages.findMany({
        where: eq(chatMessages.userId, ctx.user.id),
        orderBy: (chatMessages, { desc }) => [desc(chatMessages.createdAt), desc(chatMessages.id)],
        limit: 10,
      });

      // Fetch user's financial data for context-aware advice
      const [profile, financial, userGoals, holdings, retirement, inrRates] = await Promise.all([
        db.query.userProfiles.findFirst({ where: eq(userProfiles.userId, ctx.user.id) }),
        db.query.financialProfiles.findFirst({ where: eq(financialProfiles.userId, ctx.user.id) }),
        db.query.goals.findMany({ where: eq(goalsTable.userId, ctx.user.id) }),
        db.query.assetHoldings.findMany({ where: eq(assetHoldings.userId, ctx.user.id) }),
        db.query.retirementModels.findFirst({ where: eq(retirementModels.userId, ctx.user.id) }),
        getINRRates(),
      ]);

      const financialContext = buildFinancialContext(
        profile,
        financial,
        userGoals,
        holdings,
        retirement,
        inrRates,
      );

      const systemPrompt = `You are WealthWise, a professional financial planning advisor specialized in Indian personal finance. You provide advice on:
- Goal-based financial planning (retirement, education, home buying, etc.)
- Asset allocation across Indian investment options (equity mutual funds, debt funds, PPF, NPS, gold, real estate)
- Tax planning under Indian tax regime
- Cash flow management and budgeting
- Risk assessment and emergency planning
- SIP and lump sum investment strategies

Be concise, practical, and culturally aware of Indian financial context. Use rupee amounts where relevant. Suggest specific fund categories or instruments when appropriate. Keep responses under 200 words.

When the user's financial context is provided below, use it to give personalized, specific advice. Reference their actual numbers, goals, and portfolio when relevant. If they ask general questions, still give general answers but relate it to their situation when helpful.${financialContext}`;

      const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
        { role: "system", content: systemPrompt },
        ...history.reverse().map((h) => ({
          role: (h.role === "assistant" ? "assistant" : "user") as "user" | "assistant",
          content: h.content,
        })),
        { role: "user", content: input.message },
      ];

      try {
        const { content: assistantMessage } = await generateChatCompletion(messages, {
          temperature: 0.7,
          maxTokens: 500,
          timeoutMs: 45_000,
          oidcToken: ctx.req.headers.get("x-vercel-oidc-token") ?? undefined,
        });

        await db.transaction(async (tx) => {
          await tx.insert(chatMessages).values([
            {
              userId: ctx.user.id,
              role: "user",
              content: input.message,
            },
            {
              userId: ctx.user.id,
              role: "assistant",
              content: assistantMessage,
            },
          ]);
        });

        return { response: assistantMessage };
      } catch (error) {
        console.error("[chat] LLM service error:", error instanceof Error ? error.message : error);

        const fallbackResponse =
          "I'm temporarily unable to respond. Configure GEMINI_API_KEY (or AI_GATEWAY_API_KEY on Vercel) and try again.";

        // Don't persist fallback messages to avoid DB bloat
        return { response: fallbackResponse };
      }
    }),
});
