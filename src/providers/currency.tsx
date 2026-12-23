import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { trpc } from "@/providers/trpc";
import {
  convertCurrency,
  convertFromINR,
  convertToINR,
  formatMoney,
  formatMoneyCompact,
} from "@/lib/format";
import {
  normalizeBaseCurrency,
  type CalculationBaseCurrency,
} from "@contracts/constants";

const STORAGE_KEY = "ww_display_currency";

function readStoredCurrency(): CalculationBaseCurrency | null {
  if (typeof window === "undefined") return null;
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    return val ? normalizeBaseCurrency(val) : null;
  } catch {
    return null;
  }
}

type DisplayCurrencyContextValue = {
  currency: CalculationBaseCurrency;
  symbol: string;
  setCurrency: (nextCurrency: CalculationBaseCurrency | string) => void;
  rates: Record<string, number>;
  ratesUpdatedAt: string | null;
  isFallback: boolean;
  refreshRates: () => Promise<void>;
  fromINR: (amountInr: number | string | null | undefined) => number;
  toINR: (amountInBase: number | string | null | undefined) => number;
  convert: (amount: number, fromCurrency: string, toCurrency?: string) => number;
  format: (amountInr: number | string | null | undefined) => string;
  formatCompact: (amountInr: number | string | null | undefined) => string;
  formatNative: (amountNative: number | string | null | undefined, nativeCurrency?: string) => string;
};

const DisplayCurrencyContext = createContext<DisplayCurrencyContextValue | null>(null);

export function DisplayCurrencyProvider({ children }: { children: ReactNode }) {
  const [localOverride, setLocalOverride] = useState<CalculationBaseCurrency | null>(() =>
    readStoredCurrency(),
  );
  const utils = trpc.useUtils();

  const { data: me } = trpc.localAuth.me.useQuery(undefined, {
    retry: false,
    staleTime: 60_000,
  });
  const { data: userProfile } = trpc.profile.getUserProfile.useQuery(undefined, {
    enabled: !!me,
    retry: false,
    staleTime: 60_000,
  });
  const { data: ratesData } = trpc.currency.rates.useQuery(undefined, {
    staleTime: 5 * 60_000,
  });

  const updatePref = trpc.profile.updateDisplayPreferences.useMutation({
    onSuccess: () => {
      void utils.profile.getUserProfile.invalidate();
    },
  });

  const serverCurrency = userProfile?.displayCurrency
    ? normalizeBaseCurrency(userProfile.displayCurrency)
    : null;
  const currency: CalculationBaseCurrency = localOverride ?? serverCurrency ?? "INR";
  const symbol = currency === "USD" ? "$" : "₹";

  const setCurrency = useCallback(
    (next: CalculationBaseCurrency | string) => {
      const normalized = normalizeBaseCurrency(next);
      setLocalOverride(normalized);
      try {
        window.localStorage.setItem(STORAGE_KEY, normalized);
      } catch {
        // ignore storage errors
      }
      if (me) {
        updatePref.mutate({ displayCurrency: normalized });
      }
    },
    [me, updatePref],
  );

  const rates = useMemo(() => ratesData?.rates ?? { INR: 1 }, [ratesData?.rates]);
  const ratesUpdatedAt = ratesData?.updatedAt ?? null;
  const isFallback = ratesData?.isFallback ?? false;

  const refreshRates = useCallback(async () => {
    const fresh = await utils.currency.rates.fetch({ forceRefresh: true });
    utils.currency.rates.setData(undefined, fresh);
  }, [utils]);

  const fromINR = useCallback(
    (amountInr: number | string | null | undefined) => {
      const num = Number(amountInr ?? 0);
      if (!Number.isFinite(num)) return 0;
      return convertFromINR(num, currency, rates);
    },
    [currency, rates],
  );

  const toINR = useCallback(
    (amountInBase: number | string | null | undefined) => {
      const num = Number(amountInBase ?? 0);
      if (!Number.isFinite(num)) return 0;
      return convertToINR(num, currency, rates);
    },
    [currency, rates],
  );

  const convert = useCallback(
    (amount: number, fromCurrency: string, toCurrency?: string) => {
      if (!Number.isFinite(amount)) return 0;
      return convertCurrency(amount, fromCurrency, toCurrency ?? currency, rates);
    },
    [currency, rates],
  );

  const format = useCallback(
    (amountInr: number | string | null | undefined) => {
      if (amountInr === null || amountInr === undefined || amountInr === "") {
        return formatMoney(0, currency);
      }
      const num = Number(amountInr);
      if (!Number.isFinite(num)) return formatMoney(0, currency);
      return formatMoney(convertFromINR(num, currency, rates), currency);
    },
    [currency, rates],
  );

  const formatCompactValue = useCallback(
    (amountInr: number | string | null | undefined) => {
      if (amountInr === null || amountInr === undefined || amountInr === "") {
        return formatMoneyCompact(0, currency);
      }
      const num = Number(amountInr);
      if (!Number.isFinite(num)) return formatMoneyCompact(0, currency);
      return formatMoneyCompact(convertFromINR(num, currency, rates), currency);
    },
    [currency, rates],
  );

  const formatNative = useCallback(
    (amountNative: number | string | null | undefined, nativeCurrency = "INR") =>
      formatMoney(amountNative, nativeCurrency),
    [],
  );

  const value = useMemo(
    () => ({
      currency,
      symbol,
      setCurrency,
      rates,
      ratesUpdatedAt,
      isFallback,
      refreshRates,
      fromINR,
      toINR,
      convert,
      format,
      formatCompact: formatCompactValue,
      formatNative,
    }),
    [
      currency,
      symbol,
      setCurrency,
      rates,
      ratesUpdatedAt,
      isFallback,
      refreshRates,
      fromINR,
      toINR,
      convert,
      format,
      formatCompactValue,
      formatNative,
    ],
  );

  return (
    <DisplayCurrencyContext.Provider value={value}>
      {children}
    </DisplayCurrencyContext.Provider>
  );
}

export function useDisplayCurrency() {
  const ctx = useContext(DisplayCurrencyContext);
  if (!ctx) {
    return {
      currency: "INR" as CalculationBaseCurrency,
      symbol: "₹",
      setCurrency: () => undefined,
      rates: { INR: 1 } as Record<string, number>,
      ratesUpdatedAt: null,
      isFallback: false,
      refreshRates: async () => undefined,
      fromINR: (v: number | string | null | undefined) => Number(v ?? 0) || 0,
      toINR: (v: number | string | null | undefined) => Number(v ?? 0) || 0,
      convert: (amount: number) => (Number.isFinite(amount) ? amount : 0),
      format: (v: number | string | null | undefined) => formatMoney(v, "INR"),
      formatCompact: (v: number | string | null | undefined) => formatMoneyCompact(v, "INR"),
      formatNative: (v: number | string | null | undefined, c = "INR") => formatMoney(v, c),
    };
  }
  return ctx;
}
