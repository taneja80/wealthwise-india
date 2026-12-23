import { describe, expect, it } from "vitest";
import { currencyEntriesSchema } from "./profile-router";

describe("currencyEntriesSchema", () => {
  it("accepts mixed-currency line items and custom asset classes and normalizes currency casing", () => {
    const res = currencyEntriesSchema.safeParse({
      version: 1,
      fxUpdatedAt: null,
      incomeItems: [
        { id: "i1", label: "Salary", amount: 12000, currency: "usd" },
        { id: "i2", label: "Rental", amount: 45000, currency: "inr" },
      ],
      expenseItems: [{ id: "e1", label: "Living", amount: 4000, currency: "sgd" }],
      emergencyFundItems: [],
      liabilityItems: [],
      assetItems: [
        {
          id: "a1",
          assetClass: "real_estate",
          assetClassLabel: "Dubai Apartment",
          label: "Marina 1BR",
          amount: 1200000,
          currency: "aed",
        },
      ],
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.incomeItems[0].currency).toBe("USD");
      expect(res.data.assetItems[0].currency).toBe("AED");
    }
  });

  it("rejects negative amounts or invalid core asset class", () => {
    const badAmount = currencyEntriesSchema.safeParse({
      version: 1,
      incomeItems: [{ id: "i1", label: "Bad", amount: -100, currency: "USD" }],
    });
    expect(badAmount.success).toBe(false);

    const badClass = currencyEntriesSchema.safeParse({
      version: 1,
      assetItems: [
        {
          id: "a1",
          assetClass: "crypto_invalid",
          assetClassLabel: "Crypto",
          amount: 500,
          currency: "USD",
        },
      ],
    });
    expect(badClass.success).toBe(false);
  });
});
