import { describe, expect, it } from "vitest";
import {
  containsLikelySensitiveCredential,
  jsonBackupSchema,
  nomineeInputSchema,
} from "./backup-schema";

describe("nomineeInputSchema & secret guardrail", () => {
  it("allows clean institution, nominee, and phone/branch notes", () => {
    const parsed = nomineeInputSchema.safeParse({
      institution: "Interactive Brokers (HK)",
      accountType: "Brokerage",
      country: "HK",
      nomineeName: "Spouse Name",
      relationship: "Spouse",
      nomineeSharePct: 100,
      contactOrNotes: "Call RM John at +852 9123 4567; will stored in HK safe",
      verifiedAt: "2026-12-01",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects passwords, PINs, seed phrases, and 12+ digit account numbers", () => {
    expect(containsLikelySensitiveCredential("password: mySecret123")).toBe(true);
    expect(containsLikelySensitiveCredential("pin=4590")).toBe(true);
    expect(containsLikelySensitiveCredential("1234 5678 9012 3456")).toBe(true);

    const withAcct = nomineeInputSchema.safeParse({
      institution: "HDFC Bank",
      accountType: "NRE Savings",
      country: "IN",
      nomineeName: "Spouse",
      nomineeSharePct: 100,
      contactOrNotes: "Account 50100234567890",
    });
    expect(withAcct.success).toBe(false);
  });
});

describe("jsonBackupSchema", () => {
  it("validates a complete multi-currency JSON backup round-trip", () => {
    const res = jsonBackupSchema.safeParse({
      version: 1,
      app: "wealthwise-india",
      exportedAt: "2026-12-15T16:00:00.000Z",
      backup: {
        userProfile: {
          age: 38,
          profession: "Engineer",
          residencyStatus: "nri",
          residenceCountry: "HK",
          displayCurrency: "USD",
        },
        financialProfile: {
          monthlyIncome: "500000",
          monthlyExpenses: 180000,
          emergencyFund: "1500000",
        },
        goals: [
          {
            name: "Retirement",
            category: "retirement",
            targetAmount: "100000000",
            timelineYears: 14,
            priority: "high",
          },
        ],
        assetHoldings: [
          {
            assetClass: "international",
            instrument: "VWRA UCITS ETF",
            currentValue: "8500000",
            expectedReturn: "8.5",
            currency: "USD",
            country: "IE",
            accountType: "offshore",
          },
        ],
        nomineeRegistry: [
          {
            institution: "MFCentral",
            accountType: "Mutual Funds",
            country: "IN",
            nomineeName: "Spouse",
            nomineeSharePct: 100,
          },
        ],
      },
    });
    expect(res.success).toBe(true);
  });

  it("rejects mismatched backup version or malformed payload", () => {
    const bad = jsonBackupSchema.safeParse({
      version: 2,
      app: "wealthwise-india",
      backup: {},
    });
    expect(bad.success).toBe(false);
  });
});
