import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { trpc } from "@/providers/trpc";
import {
  DISPLAY_CURRENCIES,
  convertFromINR,
  formatMoney,
  formatMoneyCompact,
} from "@/lib/format";

const STORAGE_KEY = "ww_display_currency";
const VALID_CODES = new Set<string>(DISPLAY_CURRENCIES.map((c) => c.code));

function readStoredCurrency(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const val = window.localStorage.getItem(STORAGE_KEY)?.toUpperCase();
    return val && VALID_CODES.has(val) ? val : null;
  } catch {
    return null;
  }
}

type DisplayCurrencyContextValue = {
  currency: string;
  setCurrency: (nextCurrency: string) => void;
  rates: Record<string, number>;
  isFallback: boolean;
  fromINR: (amountInr: number | string | null | undefined) => number;
  format: (amountInr: number | string | null | undefined) => string;
  formatCompact: (amountInr: number | string | null | undefined) => string;
  formatNative: (amountNative: number | string | null | undefined, nativeCurrency?: string) => string;
};

const DisplayCurrencyContext = createContext<DisplayCurrencyContextValue | null>(null);

export function DisplayCurrencyProvider({ children }: { children: ReactNode }) {
  const [localOverride, setLocalOverride] = useState<string | null>(() => readStoredCurrency());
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

  const profileCurrency = userProfile?.displayCurrency?.toUpperCase();
  const serverCurrency = profileCurrency && VALID_CODES.has(profileCurrency) ? profileCurrency : null;
  const currency = localOverride ?? serverCurrency ?? "INR";

  const setCurrency = useCallback(
    (next: string) => {
      const normalized = next.trim().toUpperCase();
      if (!VALID_CODES.has(normalized)) return;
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
  const isFallback = ratesData?.isFallback ?? false;

  const fromINR = useCallback(
    (amountInr: number | string | null | undefined) => {
      const num = Number(amountInr ?? 0);
      if (!Number.isFinite(num)) return 0;
      return convertFromINR(num, currency, rates);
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
      setCurrency,
      rates,
      isFallback,
      fromINR,
      format,
      formatCompact: formatCompactValue,
      formatNative,
    }),
    [currency, setCurrency, rates, isFallback, fromINR, format, formatCompactValue, formatNative],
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
      currency: "INR",
      setCurrency: () => undefined,
      rates: { INR: 1 },
      isFallback: false,
      fromINR: (v: number | string | null | undefined) => Number(v ?? 0) || 0,
      format: (v: number | string | null | undefined) => formatMoney(v, "INR"),
      formatCompact: (v: number | string | null | undefined) => formatMoneyCompact(v, "INR"),
      formatNative: (v: number | string | null | undefined, c = "INR") => formatMoney(v, c),
    };
  }
  return ctx;
}
