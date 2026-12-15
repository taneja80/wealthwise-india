import { localAuthRouter } from "./local-auth-router";
import { profileRouter } from "./profile-router";
import { goalsRouter } from "./goals-router";
import { cashFlowRouter } from "./cashflow-router";
import { allocationRouter } from "./allocation-router";
import { chatRouter } from "./chat-router";
import { taxRouter } from "./tax-router";
import { retirementRouter } from "./retirement-router";
import { assetRouter } from "./asset-router";
import { accountRouter } from "./account-router";
import { exportRouter } from "./export-router";
import { importRouter } from "./import-router";
import { currencyRouter } from "./currency-router";
import { mfRouter } from "./mf-router";
import { recurringRouter } from "./recurring-router";
import { familyRouter } from "./family-router";
import { expenseRouter } from "./expense-router";
import { netWorthRouter } from "./networth-router";
import { intelligenceRouter } from "./intelligence-router";
import { createRouter, publicQuery } from "./middleware";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  localAuth: localAuthRouter,
  profile: profileRouter,
  goals: goalsRouter,
  cashFlow: cashFlowRouter,
  allocation: allocationRouter,
  chat: chatRouter,
  tax: taxRouter,
  retirement: retirementRouter,
  asset: assetRouter,
  account: accountRouter,
  export: exportRouter,
  import: importRouter,
  currency: currencyRouter,
  mf: mfRouter,
  recurring: recurringRouter,
  family: familyRouter,
  expense: expenseRouter,
  netWorth: netWorthRouter,
  intelligence: intelligenceRouter,
});

export type AppRouter = typeof appRouter;
