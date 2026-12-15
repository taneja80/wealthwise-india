import { z } from "zod";
import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { chatMessages, userProfiles, financialProfiles, goals as goalsTable, assetHoldings, retirementModels } from "@db/schema";
import { eq, sql } from "drizzle-orm";
import { enforceRateLimit, RateLimits } from "./lib/rate-limit";
import { generateChatCompletion } from "./lib/llm";
import { getINRRates } from "./currency-router";
import {
  buildAdvisorFinancialContext,
  buildAdvisorSystemPrompt,
} from "./lib/advisor-context";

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

      const financialContext = buildAdvisorFinancialContext({
        profile,
        financial,
        goals: userGoals,
        holdings,
        retirement,
        inrRates,
      });

      const systemPrompt = buildAdvisorSystemPrompt({
        displayCurrency: profile?.displayCurrency,
        residencyStatus: profile?.residencyStatus,
        residenceCountry: profile?.residenceCountry,
        financialContext,
      });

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
          maxTokens: 750,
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
