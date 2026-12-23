import { useState, useMemo, useEffect, useCallback } from "react";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ArrowLeft,
  Wallet,
  CheckCircle2,
  Info,
  Plus,
  Trash2,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import {
  ASSET_CLASS_PRESETS,
  CALCULATION_BASE_CURRENCIES,
  SUPPORTED_CURRENCIES,
  type CoreAssetClass,
} from "@contracts/constants";
import {
  computeFinancialProfileTotalsInr,
  hydrateLegacyFinancialProfileEntries,
  type CurrencyMoneyItem,
  type FinancialProfileCurrencyEntries,
  type ProfileAssetItem,
} from "@contracts/financial-profile";
import { useDisplayCurrency } from "@/providers/currency";
import { AssetClassSelect } from "@/components/AssetClassSelect";

const COUNTRY_DEFAULT_CURRENCY: Record<string, string> = {
  IN: "INR",
  US: "USD",
  SG: "SGD",
  HK: "HKD",
  AU: "AUD",
  CA: "CAD",
  EU: "EUR",
  IE: "EUR",
  GB: "GBP",
  AE: "AED",
  TH: "THB",
};

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function TooltipLabel({ label, tip }: { label: string; tip: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <Label className="text-sm font-medium text-[#0f1a2e]">{label}</Label>
      <Tooltip>
        <TooltipTrigger asChild>
          <Info className="w-3.5 h-3.5 text-muted-foreground/60 cursor-help" />
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-xs text-xs">
          <p>{tip}</p>
        </TooltipContent>
      </Tooltip>
    </div>
  );
}

type MoneyListSectionProps = {
  title: string;
  tip: string;
  addLabel: string;
  items: CurrencyMoneyItem[];
  onChange: (items: CurrencyMoneyItem[]) => void;
  defaultCurrency: string;
  labelPlaceholder: string;
  amountPlaceholder: string;
  baseCurrency: string;
  formatConverted: (amount: number, fromCurrency: string) => string;
  allowEmpty?: boolean;
};

function MoneyListSection({
  title,
  tip,
  addLabel,
  items,
  onChange,
  defaultCurrency,
  labelPlaceholder,
  amountPlaceholder,
  baseCurrency,
  formatConverted,
  allowEmpty = false,
}: MoneyListSectionProps) {
  const updateItem = (id: string, patch: Partial<CurrencyMoneyItem>) => {
    onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const removeItem = (id: string) => {
    onChange(items.filter((item) => item.id !== id));
  };

  const addItem = () => {
    onChange([
      ...items,
      { id: makeId("row"), label: "", amount: 0, currency: defaultCurrency },
    ]);
  };

  return (
    <div className="space-y-2.5 pt-2 border-t border-border/50 first:border-t-0 first:pt-0">
      <div className="flex items-center justify-between gap-2">
        <TooltipLabel label={title} tip={tip} />
        <Button type="button" variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={addItem}>
          <Plus className="w-3 h-3" />
          {addLabel}
        </Button>
      </div>
      <div className="space-y-2">
        {items.map((item) => {
          const showEquiv = item.amount > 0 && item.currency.toUpperCase() !== baseCurrency;
          const canRemove = allowEmpty ? items.length > 0 : items.length > 1;
          return (
            <div key={item.id} className="space-y-1">
              <div className="grid grid-cols-12 gap-2 items-center">
                <div className="col-span-5">
                  <Input
                    value={item.label}
                    placeholder={labelPlaceholder}
                    className="h-9 text-sm"
                    onChange={(e) => updateItem(item.id, { label: e.target.value })}
                  />
                </div>
                <div className="col-span-3">
                  <Input
                    type="number"
                    min={0}
                    step="any"
                    value={item.amount === 0 ? "" : item.amount}
                    placeholder={amountPlaceholder}
                    className="h-9 text-sm"
                    onChange={(e) => {
                      const val = e.target.value === "" ? 0 : Math.max(0, Number(e.target.value) || 0);
                      updateItem(item.id, { amount: val });
                    }}
                  />
                </div>
                <div className={canRemove ? "col-span-3" : "col-span-4"}>
                  <Select
                    value={item.currency}
                    onValueChange={(v) => updateItem(item.id, { currency: v })}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SUPPORTED_CURRENCIES.map((c) => (
                        <SelectItem key={c.code} value={c.code} className="text-xs">
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {canRemove && (
                  <div className="col-span-1 flex justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-red-500"
                      aria-label={`Remove ${item.label || "row"}`}
                      onClick={() => removeItem(item.id)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                )}
              </div>
              {showEquiv && (
                <p className="text-[11px] text-muted-foreground pl-1">
                  ≈ {formatConverted(item.amount, item.currency)} ({baseCurrency})
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function FinancialProfile() {
  useAuth({ redirectOnUnauthenticated: true });
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const {
    currency: baseCurrency,
    setCurrency: setBaseCurrency,
    rates,
    isFallback,
    format,
    convert,
    refreshRates,
  } = useDisplayCurrency();

  const [step, setStep] = useState(1);
  const [hydrated, setHydrated] = useState(false);
  const [refreshingFx, setRefreshingFx] = useState(false);

  const { data: userProfile } = trpc.profile.getUserProfile.useQuery();
  const { data: existingProfile } = trpc.profile.getFinancialProfile.useQuery();

  const inferredCurrency = useMemo(() => {
    const country = userProfile?.residenceCountry?.toUpperCase();
    if (country && COUNTRY_DEFAULT_CURRENCY[country]) {
      return COUNTRY_DEFAULT_CURRENCY[country];
    }
    return baseCurrency;
  }, [userProfile?.residenceCountry, baseCurrency]);

  const [entries, setEntries] = useState<FinancialProfileCurrencyEntries>(() =>
    hydrateLegacyFinancialProfileEntries(null, "INR"),
  );
  const [inflationScenario, setInflationScenario] = useState<"low" | "moderate" | "high">("moderate");
  const [planningHorizon, setPlanningHorizon] = useState("30");

  useEffect(() => {
    if (hydrated || existingProfile === undefined) return;
    const frameId = requestAnimationFrame(() => {
      if (existingProfile) {
        if (existingProfile.currencyEntries) {
          setEntries(existingProfile.currencyEntries);
        } else {
          setEntries(hydrateLegacyFinancialProfileEntries(existingProfile, "INR"));
        }
        setInflationScenario(existingProfile.inflationScenario ?? "moderate");
        setPlanningHorizon(String(existingProfile.planningHorizon ?? 30));
      } else {
        setEntries(hydrateLegacyFinancialProfileEntries(null, inferredCurrency));
      }
      setHydrated(true);
    });
    return () => cancelAnimationFrame(frameId);
  }, [existingProfile, hydrated, inferredCurrency]);

  const formatConvertedInBase = useCallback(
    (amount: number, fromCurrency: string) => {
      const converted = convert(amount, fromCurrency, baseCurrency);
      const sym = baseCurrency === "USD" ? "$" : "₹";
      const locale = baseCurrency === "INR" ? "en-IN" : "en-US";
      return `${sym}${Math.round(converted).toLocaleString(locale)}`;
    },
    [convert, baseCurrency],
  );

  const liveTotalsInr = useMemo(() => {
    try {
      return computeFinancialProfileTotalsInr(entries, rates);
    } catch {
      // Fall back to ignoring currencies whose rate hasn't arrived yet during initial load
      const safeEntries: FinancialProfileCurrencyEntries = {
        ...entries,
        incomeItems: entries.incomeItems.filter(
          (i) => i.currency.toUpperCase() === "INR" || (rates[i.currency.toUpperCase()] ?? 0) > 0,
        ),
        expenseItems: entries.expenseItems.filter(
          (i) => i.currency.toUpperCase() === "INR" || (rates[i.currency.toUpperCase()] ?? 0) > 0,
        ),
        emergencyFundItems: entries.emergencyFundItems.filter(
          (i) => i.currency.toUpperCase() === "INR" || (rates[i.currency.toUpperCase()] ?? 0) > 0,
        ),
        liabilityItems: entries.liabilityItems.filter(
          (i) => i.currency.toUpperCase() === "INR" || (rates[i.currency.toUpperCase()] ?? 0) > 0,
        ),
        assetItems: entries.assetItems.filter(
          (i) => i.currency.toUpperCase() === "INR" || (rates[i.currency.toUpperCase()] ?? 0) > 0,
        ),
      };
      return computeFinancialProfileTotalsInr(safeEntries, rates);
    }
  }, [entries, rates]);

  const liveNetWorthInr = liveTotalsInr.totalAssets - liveTotalsInr.totalLiabilities;
  const liveMonthlySavingsInr = liveTotalsInr.monthlyIncome - liveTotalsInr.monthlyExpenses;
  const usdRate = rates.USD;

  const createFinancialProfile = trpc.profile.createFinancialProfile.useMutation({
    onSuccess: () => {
      void utils.profile.getFinancialProfile.invalidate();
      void utils.netWorth.history.invalidate();
      void utils.tax.calculate.invalidate();
      void utils.cashFlow.get.invalidate();
      if (step === 1) {
        setStep(2);
      }
    },
    onError: (err) => toast.error(err.message),
  });

  const refreshProfileFx = trpc.profile.refreshFinancialProfileFx.useMutation({
    onSuccess: (res) => {
      void utils.profile.getFinancialProfile.invalidate();
      void utils.netWorth.history.invalidate();
      if (res.updated) {
        toast.success(
          res.isFallback
            ? "FX rates refreshed (using fallback rates)"
            : "FX rates refreshed and INR totals updated",
        );
      }
    },
    onError: (err) => toast.error(err.message),
  });

  const handleRefreshFx = async () => {
    setRefreshingFx(true);
    try {
      await refreshRates();
      if (existingProfile?.currencyEntries) {
        await refreshProfileFx.mutateAsync();
      } else {
        toast.success("Live FX rates refreshed");
      }
    } catch {
      toast.error("Could not refresh FX rates");
    } finally {
      setRefreshingFx(false);
    }
  };

  const addAssetRow = () => {
    const defaultPreset = ASSET_CLASS_PRESETS[0];
    setEntries((prev) => ({
      ...prev,
      assetItems: [
        ...prev.assetItems,
        {
          id: makeId("asset"),
          assetClass: defaultPreset.coreBucket,
          assetClassLabel: defaultPreset.label,
          label: "",
          amount: 0,
          currency: inferredCurrency,
        },
      ],
    }));
  };

  const updateAssetRow = (id: string, patch: Partial<ProfileAssetItem>) => {
    setEntries((prev) => ({
      ...prev,
      assetItems: prev.assetItems.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  };

  const removeAssetRow = (id: string) => {
    setEntries((prev) => ({
      ...prev,
      assetItems: prev.assetItems.filter((item) => item.id !== id),
    }));
  };

  const handleSubmit = () => {
    const sanitizedAssets = entries.assetItems
      .filter((a) => a.amount > 0 || a.assetClassLabel.trim().length > 0)
      .map((a) => ({
        ...a,
        assetClassLabel: a.assetClassLabel.trim() || "Custom Asset",
        currency: a.currency.toUpperCase(),
      }));

    const payloadEntries: FinancialProfileCurrencyEntries = {
      version: 1,
      fxUpdatedAt: entries.fxUpdatedAt,
      incomeItems: entries.incomeItems.map((i) => ({ ...i, currency: i.currency.toUpperCase() })),
      expenseItems: entries.expenseItems.map((i) => ({ ...i, currency: i.currency.toUpperCase() })),
      emergencyFundItems: entries.emergencyFundItems.map((i) => ({
        ...i,
        currency: i.currency.toUpperCase(),
      })),
      liabilityItems: entries.liabilityItems.map((i) => ({
        ...i,
        currency: i.currency.toUpperCase(),
      })),
      assetItems: sanitizedAssets,
    };

    createFinancialProfile.mutate({
      currencyEntries: payloadEntries,
      inflationScenario,
      planningHorizon: Number(planningHorizon) || 30,
    });
  };

  const hasValidCoreEntries = liveTotalsInr.monthlyIncome > 0 || liveTotalsInr.monthlyExpenses > 0;

  return (
    <TooltipProvider delayDuration={300}>
      <div className="max-w-3xl mx-auto">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <div className="mb-8">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#d4a843] mb-2">
              Setup · Step 2 of 3
            </p>
            <div className="flex items-center gap-2 mb-2">
              <div className="w-8 h-8 rounded-lg bg-[#1a2744] flex items-center justify-center">
                <Wallet className="w-4 h-4 text-[#d4a843]" />
              </div>
              <h1 className="text-2xl font-bold text-[#0f1a2e]">Financial Profile</h1>
            </div>
            <p className="text-muted-foreground">
              Enter income, expenses, and assets in any NRI currency — everything converts cleanly into your chosen base currency.
            </p>
          </div>

          <div className="flex items-center gap-2 mb-6">
            <Tooltip>
              <TooltipTrigger asChild>
                <div className={`h-2 flex-1 rounded-full transition-colors cursor-help ${step >= 1 ? "bg-[#d4a843]" : "bg-muted"}`} />
              </TooltipTrigger>
              <TooltipContent side="bottom" className="text-xs">Income &amp; Assets</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <div className={`h-2 flex-1 rounded-full transition-colors cursor-help ${step >= 2 ? "bg-[#d4a843]" : "bg-muted"}`} />
              </TooltipTrigger>
              <TooltipContent side="bottom" className="text-xs">Confirmation</TooltipContent>
            </Tooltip>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">
                {step === 1 ? "Multi-Currency Income, Liabilities & Assets" : "All Set!"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              {step === 1 && (
                <>
                  {/* Calculation Base Toggle + Live FX Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-border/60">
                    <div className="flex items-center gap-2.5">
                      <span className="text-xs font-medium text-[#0f1a2e]">Calculation Base</span>
                      <div
                        role="group"
                        aria-label="Calculation base currency"
                        className="inline-flex rounded-lg border border-border bg-white p-0.5"
                      >
                        {CALCULATION_BASE_CURRENCIES.map((code) => (
                          <button
                            key={code}
                            type="button"
                            onClick={() => setBaseCurrency(code)}
                            className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                              baseCurrency === code
                                ? "bg-[#1a2744] text-white"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {code === "INR" ? "INR (₹)" : "USD ($)"}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      {usdRate ? (
                        <span>
                          1 USD ≈ ₹{usdRate.toFixed(2)}
                          {isFallback ? " (fallback)" : ""}
                        </span>
                      ) : null}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs gap-1"
                        onClick={handleRefreshFx}
                        disabled={refreshingFx}
                      >
                        <RefreshCw className={`w-3 h-3 ${refreshingFx ? "animate-spin" : ""}`} />
                        Refresh FX
                      </Button>
                    </div>
                  </div>

                  {/* Live Summary */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 bg-muted/50 rounded-xl">
                    <div>
                      <p className="text-[11px] text-muted-foreground">Live Net Worth</p>
                      <p className={`text-sm sm:text-base font-bold ${liveNetWorthInr >= 0 ? "text-emerald-600" : "text-red-500"}`}>
                        {format(liveNetWorthInr)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">Total Assets</p>
                      <p className="text-sm sm:text-base font-bold text-[#0f1a2e]">
                        {format(liveTotalsInr.totalAssets)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">Total Liabilities</p>
                      <p className="text-sm sm:text-base font-bold text-[#0f1a2e]">
                        {format(liveTotalsInr.totalLiabilities)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">Monthly Savings</p>
                      <p className={`text-sm sm:text-base font-bold ${liveMonthlySavingsInr >= 0 ? "text-emerald-600" : "text-red-500"}`}>
                        {format(liveMonthlySavingsInr)}
                      </p>
                    </div>
                  </div>

                  {/* Income */}
                  <MoneyListSection
                    title="Monthly Income"
                    tip="Add each income stream (salary, bonus avg, India rent, dividends) in the currency you receive it."
                    addLabel="Add Income Source"
                    items={entries.incomeItems}
                    onChange={(incomeItems) => setEntries((prev) => ({ ...prev, incomeItems }))}
                    defaultCurrency={inferredCurrency}
                    labelPlaceholder="e.g., Salary, India Rent"
                    amountPlaceholder="10,000"
                    baseCurrency={baseCurrency}
                    formatConverted={formatConvertedInBase}
                  />

                  {/* Expenses */}
                  <MoneyListSection
                    title="Monthly Expenses"
                    tip="Add recurring living costs, rent, EMIs, and family support in each currency you pay them."
                    addLabel="Add Expense"
                    items={entries.expenseItems}
                    onChange={(expenseItems) => setEntries((prev) => ({ ...prev, expenseItems }))}
                    defaultCurrency={inferredCurrency}
                    labelPlaceholder="e.g., Rent & Living, Parents"
                    amountPlaceholder="4,000"
                    baseCurrency={baseCurrency}
                    formatConverted={formatConvertedInBase}
                  />

                  {/* Emergency Fund */}
                  <MoneyListSection
                    title="Emergency Fund"
                    tip="Liquid cash reserves across countries. Ideally 6–12 months of living expenses."
                    addLabel="Add Account"
                    items={entries.emergencyFundItems}
                    onChange={(emergencyFundItems) =>
                      setEntries((prev) => ({ ...prev, emergencyFundItems }))
                    }
                    defaultCurrency={inferredCurrency}
                    labelPlaceholder="e.g., NRE Savings, SG Bank"
                    amountPlaceholder="25,000"
                    baseCurrency={baseCurrency}
                    formatConverted={formatConvertedInBase}
                  />

                  {/* Liabilities */}
                  <MoneyListSection
                    title="Liabilities & Loans"
                    tip="Outstanding balances on mortgages, auto loans, student loans, or other debt in any currency."
                    addLabel="Add Liability"
                    items={entries.liabilityItems}
                    onChange={(liabilityItems) => setEntries((prev) => ({ ...prev, liabilityItems }))}
                    defaultCurrency={inferredCurrency}
                    labelPlaceholder="e.g., India Home Loan, UK Mortgage"
                    amountPlaceholder="0"
                    baseCurrency={baseCurrency}
                    formatConverted={formatConvertedInBase}
                  />

                  {/* Assets (any class, any currency) */}
                  <div className="space-y-3 pt-2 border-t border-border/50">
                    <div className="flex items-center justify-between gap-2">
                      <TooltipLabel
                        label="Assets (Any Class, Any Currency)"
                        tip="Pick from 11 NRI-friendly presets (401k/MPF/CPF, RSUs, Crypto, REITs, etc.) or choose Custom to name your own asset class and pick its optimizer risk bucket."
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs gap-1"
                        onClick={addAssetRow}
                      >
                        <Plus className="w-3 h-3" />
                        Add Asset
                      </Button>
                    </div>

                    <div className="space-y-3">
                      {entries.assetItems.map((asset) => {
                        const showEquiv =
                          asset.amount > 0 && asset.currency.toUpperCase() !== baseCurrency;
                        return (
                          <div
                            key={asset.id}
                            className="p-3 rounded-lg border border-border/60 bg-white space-y-2.5"
                          >
                            <div className="flex items-start gap-2">
                              <div className="flex-1">
                                <AssetClassSelect
                                  assetClass={asset.assetClass as CoreAssetClass}
                                  assetClassLabel={asset.assetClassLabel}
                                  onChange={(next) =>
                                    updateAssetRow(asset.id, {
                                      assetClass: next.assetClass,
                                      assetClassLabel: next.assetClassLabel,
                                    })
                                  }
                                />
                              </div>
                              {entries.assetItems.length > 1 && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-9 w-9 text-muted-foreground hover:text-red-500 shrink-0"
                                  aria-label={`Remove ${asset.assetClassLabel || "asset"}`}
                                  onClick={() => removeAssetRow(asset.id)}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              )}
                            </div>

                            <div className="grid grid-cols-12 gap-2">
                              <div className="col-span-5">
                                <Input
                                  value={asset.label ?? ""}
                                  placeholder="Optional note (e.g., HK MPF, VWRA)"
                                  className="h-9 text-sm"
                                  onChange={(e) =>
                                    updateAssetRow(asset.id, { label: e.target.value })
                                  }
                                />
                              </div>
                              <div className="col-span-4">
                                <Input
                                  type="number"
                                  min={0}
                                  step="any"
                                  value={asset.amount === 0 ? "" : asset.amount}
                                  placeholder="Amount"
                                  className="h-9 text-sm"
                                  onChange={(e) => {
                                    const val =
                                      e.target.value === ""
                                        ? 0
                                        : Math.max(0, Number(e.target.value) || 0);
                                    updateAssetRow(asset.id, { amount: val });
                                  }}
                                />
                              </div>
                              <div className="col-span-3">
                                <Select
                                  value={asset.currency}
                                  onValueChange={(v) => updateAssetRow(asset.id, { currency: v })}
                                >
                                  <SelectTrigger className="h-9 text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {SUPPORTED_CURRENCIES.map((c) => (
                                      <SelectItem key={c.code} value={c.code} className="text-xs">
                                        {c.label}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                            </div>

                            {showEquiv && (
                              <p className="text-[11px] text-muted-foreground">
                                ≈ {formatConvertedInBase(asset.amount, asset.currency)} ({baseCurrency})
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Planning Assumptions */}
                  <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-border/50">
                    <div className="space-y-2">
                      <TooltipLabel
                        label="Inflation Scenario"
                        tip="Rate at which living costs rise annually. Moderate (6%) is the historical Indian average."
                      />
                      <Select
                        value={inflationScenario}
                        onValueChange={(v) => setInflationScenario(v as "low" | "moderate" | "high")}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="low">Low (4%)</SelectItem>
                          <SelectItem value="moderate">Moderate (6%)</SelectItem>
                          <SelectItem value="high">High (8%)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <TooltipLabel
                        label="Planning Horizon (Years)"
                        tip="How many years into the future you want projections. Retirement planning usually needs 25–30 years."
                      />
                      <Input
                        id="planningHorizon"
                        type="number"
                        min={1}
                        max={50}
                        placeholder="30"
                        value={planningHorizon}
                        onChange={(e) => setPlanningHorizon(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="flex items-start gap-2 p-3 bg-blue-50 rounded-lg">
                    <Info className="w-4 h-4 text-blue-500 mt-0.5 flex-shrink-0" />
                    <p className="text-xs text-blue-700">
                      Each line item saves in its original currency and converts automatically using live FX rates so switching between INR and USD never loses precision. Indian Tax calculations continue to use statutory INR slabs.
                    </p>
                  </div>

                  <div className="flex gap-3 pt-2">
                    <Button variant="outline" onClick={() => navigate("/profile-setup")}>
                      <ArrowLeft className="w-4 h-4 mr-2" />
                      Back
                    </Button>
                    <Button
                      className="flex-1 bg-[#1a2744] hover:bg-[#1a2744]/90"
                      onClick={handleSubmit}
                      disabled={createFinancialProfile.isPending || !hasValidCoreEntries}
                    >
                      {createFinancialProfile.isPending ? "Saving..." : "Continue"}
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </Button>
                  </div>
                </>
              )}

              {step === 2 && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="text-center py-6"
                >
                  <div className="w-16 h-16 rounded-full bg-emerald-50 flex items-center justify-center mx-auto mb-4">
                    <CheckCircle2 className="w-8 h-8 text-emerald-500" />
                  </div>
                  <h3 className="text-xl font-semibold text-[#0f1a2e] mb-2">
                    Financial Profile Complete!
                  </h3>
                  <p className="text-muted-foreground mb-6">
                    Now let's create your financial goals and generate projections.
                  </p>
                  <div className="flex gap-3 justify-center">
                    <Button variant="outline" onClick={() => setStep(1)}>
                      <ArrowLeft className="w-4 h-4 mr-2" />
                      Back
                    </Button>
                    <Button
                      className="bg-[#1a2744] hover:bg-[#1a2744]/90"
                      onClick={() => navigate("/goals")}
                    >
                      Create Goals
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </Button>
                  </div>
                </motion.div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </TooltipProvider>
  );
}
