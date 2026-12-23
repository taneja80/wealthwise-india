import { z } from "zod";

const CREDENTIAL_KW_RE =
  /\b(password|passwd|passcode|pin|cvv|otp|secret\s*key|seed\s*phrase|recovery\s*phrase)\s*[:=]/i;
const LONG_DIGIT_RUN_RE = /(?:\d[\s-]?){12,}/;

/**
 * Reject obvious passwords, PINs, seed phrases, or full bank/card/account numbers (12+ digits)
 * while allowing normal phone numbers (up to 11 digits) and branch/RM contact notes.
 */
export function containsLikelySensitiveCredential(text: string | null | undefined): boolean {
  if (!text) return false;
  return CREDENTIAL_KW_RE.test(text) || LONG_DIGIT_RUN_RE.test(text);
}

const noSecretsMessage =
  "For security, do not store passwords, PINs, seed phrases, or 12+ digit account/card numbers.";

const nomineeBaseObject = z.object({
  institution: z.string().trim().min(1).max(160),
  accountType: z.string().trim().min(1).max(80),
  country: z.string().trim().min(2).max(8).default("IN"),
  nomineeName: z.string().trim().min(1).max(160),
  relationship: z.string().trim().max(80).nullish(),
  nomineeSharePct: z.number().int().min(1).max(100).default(100),
  contactOrNotes: z.string().trim().max(500).nullish(),
  verifiedAt: z
    .union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal("")])
    .nullish()
    .transform((v) => (v ? v : null)),
});

function hasNoSensitiveCredentials(d: {
  institution: string;
  accountType: string;
  nomineeName: string;
  contactOrNotes?: string | null;
}) {
  return (
    !containsLikelySensitiveCredential(d.institution) &&
    !containsLikelySensitiveCredential(d.accountType) &&
    !containsLikelySensitiveCredential(d.nomineeName) &&
    !containsLikelySensitiveCredential(d.contactOrNotes)
  );
}

export const nomineeBackupItemSchema = nomineeBaseObject.refine(hasNoSensitiveCredentials, {
  message: noSecretsMessage,
});

export const nomineeInputSchema = nomineeBaseObject
  .extend({ id: z.number().int().positive().optional() })
  .refine(hasNoSensitiveCredentials, { message: noSecretsMessage });

const decStr = z
  .union([z.string(), z.number()])
  .refine((v) => Number.isFinite(Number(v)), "Must be a valid number")
  .transform((v) => String(v));

const nullableDecStr = z
  .union([z.string(), z.number()])
  .nullish()
  .refine((v) => v === null || v === undefined || v === "" || Number.isFinite(Number(v)), {
    message: "Must be a valid number",
  })
  .transform((v) => (v === null || v === undefined || v === "" ? null : String(v)));

export const jsonBackupSchema = z.object({
  version: z.literal(1),
  app: z.literal("wealthwise-india"),
  exportedAt: z.string().max(64).optional(),
  backup: z.object({
    userProfile: z
      .object({
        age: z.number().int().min(18).max(120),
        profession: z.string().max(255).nullish(),
        familyStatus: z.enum(["single", "married", "married_with_children", "retired"]).nullish(),
        dependents: z.number().int().min(0).max(30).nullish(),
        city: z.string().max(255).nullish(),
        residencyStatus: z.string().max(20).optional(),
        residenceCountry: z.string().max(8).optional(),
        displayCurrency: z.string().max(8).optional(),
      })
      .nullish(),
    financialProfile: z
      .object({
        monthlyIncome: decStr,
        monthlyExpenses: decStr,
        emergencyFund: nullableDecStr,
        totalAssets: nullableDecStr,
        totalLiabilities: nullableDecStr,
        equityInvestments: nullableDecStr,
        debtInvestments: nullableDecStr,
        realEstate: nullableDecStr,
        gold: nullableDecStr,
        otherAssets: nullableDecStr,
        inflationScenario: z.enum(["low", "moderate", "high"]).nullish(),
        planningHorizon: z.number().int().min(1).max(70).nullish(),
        currencyEntries: z
          .object({
            version: z.literal(1),
            fxUpdatedAt: z.string().max(64).nullable(),
            incomeItems: z.array(
              z.object({
                id: z.string().min(1).max(64),
                label: z.string().max(120),
                amount: z.number().finite().min(0),
                currency: z.string().length(3),
              }),
            ),
            expenseItems: z.array(
              z.object({
                id: z.string().min(1).max(64),
                label: z.string().max(120),
                amount: z.number().finite().min(0),
                currency: z.string().length(3),
              }),
            ),
            emergencyFundItems: z.array(
              z.object({
                id: z.string().min(1).max(64),
                label: z.string().max(120),
                amount: z.number().finite().min(0),
                currency: z.string().length(3),
              }),
            ),
            liabilityItems: z.array(
              z.object({
                id: z.string().min(1).max(64),
                label: z.string().max(120),
                amount: z.number().finite().min(0),
                currency: z.string().length(3),
              }),
            ),
            assetItems: z.array(
              z.object({
                id: z.string().min(1).max(64),
                assetClass: z.enum(["equity", "debt", "gold", "real_estate", "liquid", "international"]),
                assetClassLabel: z.string().min(1).max(80),
                label: z.string().max(120).optional(),
                amount: z.number().finite().min(0),
                currency: z.string().length(3),
              }),
            ),
          })
          .nullish(),
      })
      .nullish(),
    goals: z
      .array(
        z.object({
          name: z.string().min(1).max(255),
          category: z.enum([
            "retirement",
            "education",
            "home",
            "vehicle",
            "wedding",
            "travel",
            "emergency",
            "wealth",
            "other",
          ]),
          targetAmount: decStr,
          currentAmount: nullableDecStr,
          timelineYears: z.number().int().min(1).max(70),
          priority: z.enum(["high", "medium", "low"]).nullish(),
          description: z.string().max(2000).nullish(),
          monthlyContribution: nullableDecStr,
          expectedReturn: nullableDecStr,
        }),
      )
      .max(200)
      .default([]),
    assetHoldings: z
      .array(
        z.object({
          assetClass: z.enum(["equity", "debt", "gold", "real_estate", "liquid", "international"]),
          assetClassLabel: z.string().max(80).nullish(),
          instrument: z.string().min(1).max(255),
          currentValue: decStr,
          monthlySip: nullableDecStr,
          nativeMonthlySip: nullableDecStr,
          expectedReturn: decStr,
          riskScore: nullableDecStr,
          taxTreatment: z
            .enum([
              "equity_ltcg",
              "debt_interest",
              "debt_ltcg",
              "gold_ltcg",
              "real_estate_ltcg",
              "tax_free",
              "epf_tax_deferred",
            ])
            .nullish(),
          schemeCode: z.string().max(20).nullish(),
          units: nullableDecStr,
          navDate: z.string().max(20).nullish(),
          ticker: z.string().max(40).nullish(),
          lastPrice: nullableDecStr,
          priceCurrency: z.string().max(8).nullish(),
          priceDate: z.string().max(20).nullish(),
          currency: z.string().max(8).optional(),
          nativeCurrentValue: nullableDecStr,
          investedAmount: nullableDecStr,
          nativeInvestedAmount: nullableDecStr,
          platform: z.string().max(80).nullish(),
          country: z.string().max(8).optional(),
          accountType: z.string().max(20).optional(),
          terPercent: nullableDecStr,
        }),
      )
      .max(1000)
      .default([]),
    taxProfile: z
      .object({
        regime: z.enum(["old", "new"]).nullish(),
        section80c: nullableDecStr,
        section80dSelf: nullableDecStr,
        section80dParents: nullableDecStr,
        section80ccd1b: nullableDecStr,
        section24b: nullableDecStr,
        section80e: nullableDecStr,
        section80g: nullableDecStr,
        hraExemption: nullableDecStr,
        ltaClaimed: z.boolean().nullish(),
        hasNps: z.boolean().nullish(),
        hasPpf: z.boolean().nullish(),
        hasEpf: z.boolean().nullish(),
        hasHealthInsurance: z.boolean().nullish(),
        parentsSeniorCitizen: z.boolean().nullish(),
      })
      .nullish(),
    retirementModel: z
      .object({
        retirementAge: z.number().int().min(30).max(85).nullish(),
        currentMonthlyExpense: nullableDecStr,
        postRetirementExpensePercent: z.number().int().min(20).max(150).nullish(),
        healthcareInflation: nullableDecStr,
        lifestyleInflation: nullableDecStr,
        lifeExpectancy: z.number().int().min(50).max(110).nullish(),
        desiredCorpus: nullableDecStr,
        monthlyPension: nullableDecStr,
        rentalIncomePostRetirement: nullableDecStr,
        carveOutReserves: z.any().nullish(),
        contributionPlan: z.any().nullish(),
        destinationScenarios: z.any().nullish(),
      })
      .nullish(),
    recurringTransactions: z
      .array(
        z.object({
          name: z.string().min(1).max(255),
          type: z.enum(["sip", "emi", "subscription", "insurance", "rent", "other"]),
          amount: decStr,
          frequency: z.enum(["weekly", "monthly", "quarterly", "yearly"]),
          dueDay: z.number().int().min(1).max(31),
          startDate: z.string().max(10),
          endDate: z.string().max(10).nullish(),
          autoPay: z.boolean().nullish(),
          notes: z.string().max(1000).nullish(),
        }),
      )
      .max(500)
      .default([]),
    familyMembers: z
      .array(
        z.object({
          name: z.string().min(1).max(255),
          relation: z.enum(["self", "spouse", "parent", "child", "sibling"]),
          age: z.number().int().min(0).max(120).nullish(),
          monthlyIncome: nullableDecStr,
          monthlyExpenses: nullableDecStr,
          totalAssets: nullableDecStr,
          totalLiabilities: nullableDecStr,
          notes: z.string().max(1000).nullish(),
        }),
      )
      .max(100)
      .default([]),
    expenseBreakdown: z
      .array(
        z.object({
          category: z.enum([
            "rent",
            "groceries",
            "utilities",
            "emi",
            "insurance",
            "entertainment",
            "education",
            "healthcare",
            "transport",
            "subscriptions",
            "shopping",
            "dining",
            "other",
          ]),
          amount: decStr,
          month: z.string().max(7),
          notes: z.string().max(1000).nullish(),
        }),
      )
      .max(5000)
      .default([]),
    netWorthSnapshots: z
      .array(
        z.object({
          date: z.string().max(10),
          totalAssets: decStr,
          totalLiabilities: decStr,
          netWorth: decStr,
          breakdown: z.record(z.string(), z.number()).nullish(),
        }),
      )
      .max(2000)
      .default([]),
    actionChecklistItems: z
      .array(
        z.object({
          itemKey: z.string().max(120).nullish(),
          title: z.string().min(1).max(255),
          category: z.string().max(40).default("general"),
          priority: z.enum(["high", "medium", "low"]).default("medium"),
          completed: z.boolean().default(false),
          notes: z.string().max(1000).nullish(),
        }),
      )
      .max(500)
      .default([]),
    nomineeRegistry: z
      .array(nomineeBackupItemSchema)
      .max(200)
      .default([]),
  }),
});

export type JsonBackupPayload = z.infer<typeof jsonBackupSchema>;
