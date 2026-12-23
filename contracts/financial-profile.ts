import {
  CORE_ASSET_CLASS_LABELS,
  type CoreAssetClass,
} from "./constants";

export type CurrencyMoneyItem = {
  id: string;
  label: string;
  amount: number;
  currency: string;
};

export type ProfileAssetItem = {
  id: string;
  assetClass: CoreAssetClass;
  assetClassLabel: string;
  label?: string;
  amount: number;
  currency: string;
};

export type FinancialProfileCurrencyEntries = {
  version: 1;
  fxUpdatedAt: string | null;
  incomeItems: CurrencyMoneyItem[];
  expenseItems: CurrencyMoneyItem[];
  emergencyFundItems: CurrencyMoneyItem[];
  liabilityItems: CurrencyMoneyItem[];
  assetItems: ProfileAssetItem[];
};

export type CanonicalFinancialProfileTotalsInr = {
  monthlyIncome: number;
  monthlyExpenses: number;
  emergencyFund: number;
  totalAssets: number;
  totalLiabilities: number;
  equityInvestments: number;
  debtInvestments: number;
  realEstate: number;
  gold: number;
  otherAssets: number;
};

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function toInrStrict(
  amount: number,
  currency: string,
  inrRates: Record<string, number>,
): number {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount < 0) {
    throw new Error(`Invalid amount: ${String(amount)}`);
  }
  if (numericAmount === 0) return 0;

  const code = (currency || "INR").trim().toUpperCase();
  if (code === "INR") return numericAmount;

  const rate = inrRates[code];
  if (!rate || !Number.isFinite(rate) || rate <= 0) {
    throw new Error(`Unsupported or missing FX rate for currency: ${code}`);
  }
  return numericAmount * rate;
}

function sumItemsInr(
  items: CurrencyMoneyItem[],
  inrRates: Record<string, number>,
): number {
  let total = 0;
  for (const item of items) {
    total += toInrStrict(item.amount, item.currency, inrRates);
  }
  return round2(total);
}

/**
 * Convert mixed-currency line items into canonical INR columns for storage and cross-app calculations.
 * Throws if a non-zero item references a currency with a missing or invalid FX rate.
 */
export function computeFinancialProfileTotalsInr(
  entries: FinancialProfileCurrencyEntries,
  inrRates: Record<string, number>,
): CanonicalFinancialProfileTotalsInr {
  const monthlyIncome = sumItemsInr(entries.incomeItems, inrRates);
  const monthlyExpenses = sumItemsInr(entries.expenseItems, inrRates);
  const emergencyFund = sumItemsInr(entries.emergencyFundItems, inrRates);
  const totalLiabilities = sumItemsInr(entries.liabilityItems, inrRates);

  let equityInvestments = 0;
  let debtInvestments = 0;
  let realEstate = 0;
  let gold = 0;
  let otherAssets = 0;
  let totalAssets = 0;

  for (const item of entries.assetItems) {
    const inrVal = toInrStrict(item.amount, item.currency, inrRates);
    totalAssets += inrVal;
    switch (item.assetClass) {
      case "equity":
      case "international":
        equityInvestments += inrVal;
        break;
      case "debt":
        debtInvestments += inrVal;
        break;
      case "real_estate":
        realEstate += inrVal;
        break;
      case "gold":
        gold += inrVal;
        break;
      case "liquid":
      default:
        otherAssets += inrVal;
        break;
    }
  }

  return {
    monthlyIncome,
    monthlyExpenses,
    emergencyFund,
    totalAssets: round2(totalAssets),
    totalLiabilities,
    equityInvestments: round2(equityInvestments),
    debtInvestments: round2(debtInvestments),
    realEstate: round2(realEstate),
    gold: round2(gold),
    otherAssets: round2(otherAssets),
  };
}

export type LegacyFinancialProfileLike = {
  monthlyIncome?: string | number | null;
  monthlyExpenses?: string | number | null;
  emergencyFund?: string | number | null;
  totalAssets?: string | number | null;
  totalLiabilities?: string | number | null;
  equityInvestments?: string | number | null;
  debtInvestments?: string | number | null;
  realEstate?: string | number | null;
  gold?: string | number | null;
  otherAssets?: string | number | null;
};

/**
 * Hydrate legacy INR-only `financial_profiles` rows (where `currencyEntries` is null)
 * into structured INR line items without losing any recorded balance.
 */
export function hydrateLegacyFinancialProfileEntries(
  profile: LegacyFinancialProfileLike | null | undefined,
  defaultCurrency = "INR",
): FinancialProfileCurrencyEntries {
  const ccy = profile ? "INR" : (defaultCurrency || "INR").toUpperCase();
  const num = (v: string | number | null | undefined) => {
    const n = Number(v ?? 0);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };

  const incomeItems: CurrencyMoneyItem[] = [
    {
      id: "inc-1",
      label: "Primary Income",
      amount: num(profile?.monthlyIncome),
      currency: ccy,
    },
  ];
  const expenseItems: CurrencyMoneyItem[] = [
    {
      id: "exp-1",
      label: "Monthly Living Expenses",
      amount: num(profile?.monthlyExpenses),
      currency: ccy,
    },
  ];
  const emergencyFundItems: CurrencyMoneyItem[] = [
    {
      id: "ef-1",
      label: "Cash / Emergency Reserve",
      amount: num(profile?.emergencyFund),
      currency: ccy,
    },
  ];
  const liabilityItems: CurrencyMoneyItem[] = [
    {
      id: "liab-1",
      label: "Home / Other Loans",
      amount: num(profile?.totalLiabilities),
      currency: ccy,
    },
  ];

  const assetItems: ProfileAssetItem[] = [];
  const pushAsset = (
    id: string,
    assetClass: CoreAssetClass,
    amount: number,
    label?: string,
  ) => {
    if (amount > 0) {
      assetItems.push({
        id,
        assetClass,
        assetClassLabel: CORE_ASSET_CLASS_LABELS[assetClass],
        label,
        amount,
        currency: "INR",
      });
    }
  };

  const equity = num(profile?.equityInvestments);
  const debt = num(profile?.debtInvestments);
  const realEstate = num(profile?.realEstate);
  const gold = num(profile?.gold);
  const other = num(profile?.otherAssets);
  const totalAssets = num(profile?.totalAssets);

  pushAsset("asset-equity", "equity", equity);
  pushAsset("asset-debt", "debt", debt);
  pushAsset("asset-re", "real_estate", realEstate);
  pushAsset("asset-gold", "gold", gold);
  pushAsset("asset-other", "liquid", other, "Other Assets");

  const sumBuckets = equity + debt + realEstate + gold + other;
  if (totalAssets > sumBuckets + 0.01) {
    assetItems.push({
      id: "asset-unallocated",
      assetClass: "liquid",
      assetClassLabel: CORE_ASSET_CLASS_LABELS.liquid,
      label: sumBuckets > 0 ? "Other Assets" : "Total Assets",
      amount: round2(totalAssets - sumBuckets),
      currency: "INR",
    });
  }

  if (assetItems.length === 0) {
    assetItems.push({
      id: "asset-1",
      assetClass: "equity",
      assetClassLabel: CORE_ASSET_CLASS_LABELS.equity,
      label: "",
      amount: 0,
      currency: ccy,
    });
  }

  return {
    version: 1,
    fxUpdatedAt: null,
    incomeItems,
    expenseItems,
    emergencyFundItems,
    liabilityItems,
    assetItems,
  };
}

/**
 * Determine the default annual India-taxable income (INR) from a financial profile.
 * For NRI / OCI users who entered multi-currency income line items, defaults strictly
 * to INR-denominated income items so foreign salaries are not taxed under Indian slabs.
 */
export function computeIndiaTaxableAnnualIncomeInr(
  profile: {
    monthlyIncome: string | number;
    currencyEntries?: FinancialProfileCurrencyEntries | null;
  },
  residencyStatus?: string | null,
): {
  annualIncomeInr: number;
  totalGlobalAnnualIncomeInr: number;
  source: "india_inr_items" | "total_profile";
} {
  const totalMonthly = Number(profile.monthlyIncome) || 0;
  const totalGlobalAnnualIncomeInr = round2(totalMonthly * 12);
  const status = (residencyStatus ?? "resident").toLowerCase();
  const incomeItems = profile.currencyEntries?.incomeItems;

  if ((status === "nri" || status === "oci") && incomeItems && incomeItems.length > 0) {
    const inrMonthly = incomeItems
      .filter((item) => (item.currency || "").trim().toUpperCase() === "INR")
      .reduce((sum, item) => sum + Math.max(0, Number(item.amount) || 0), 0);
    return {
      annualIncomeInr: round2(inrMonthly * 12),
      totalGlobalAnnualIncomeInr,
      source: "india_inr_items",
    };
  }

  return {
    annualIncomeInr: totalGlobalAnnualIncomeInr,
    totalGlobalAnnualIncomeInr,
    source: "total_profile",
  };
}
