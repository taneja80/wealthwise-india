import { SUPPORTED_CURRENCIES } from "@contracts/constants";

export const DISPLAY_CURRENCIES = SUPPORTED_CURRENCIES;

const CURRENCY_SYMBOL_MAP: Record<string, string> = Object.fromEntries(
  SUPPORTED_CURRENCIES.map((c) => [c.code, c.symbol]),
);

/**
 * Convert a canonical INR value into `targetCurrency` using `inrRates` (`1 unit = X INR`).
 */
export function convertFromINR(
  amountInr: number,
  targetCurrency: string,
  inrRates: Record<string, number>,
): number {
  const code = (targetCurrency || "INR").toUpperCase();
  if (code === "INR") return amountInr;
  const inrPerUnit = inrRates[code];
  if (!inrPerUnit || inrPerUnit <= 0 || !Number.isFinite(inrPerUnit)) {
    return amountInr;
  }
  return amountInr / inrPerUnit;
}

/**
 * Convert an amount in `fromCurrency` into canonical INR using `inrRates` (`1 unit = X INR`).
 */
export function convertToINR(
  amount: number,
  fromCurrency: string,
  inrRates: Record<string, number>,
): number {
  const code = (fromCurrency || "INR").toUpperCase();
  if (code === "INR") return amount;
  const inrPerUnit = inrRates[code];
  if (!inrPerUnit || inrPerUnit <= 0 || !Number.isFinite(inrPerUnit)) {
    return amount;
  }
  return amount * inrPerUnit;
}

/**
 * Convert an amount from any currency to another via canonical INR rates (`1 unit = X INR`).
 */
export function convertCurrency(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
  inrRates: Record<string, number>,
): number {
  const from = (fromCurrency || "INR").toUpperCase();
  const to = (toCurrency || "INR").toUpperCase();
  if (from === to) return amount;
  const inr = convertToINR(amount, from, inrRates);
  return convertFromINR(inr, to, inrRates);
}

export function getCurrencySymbol(currency = "INR"): string {
  const code = (currency || "INR").toUpperCase();
  return CURRENCY_SYMBOL_MAP[code] ?? `${code} `;
}

/**
 * Format an amount already denominated in `currency` (INR uses Indian commas, others use en-US).
 */
export function formatMoney(
  value: number | string | undefined | null,
  currency = "INR",
): string {
  const code = (currency || "INR").toUpperCase();
  const sym = getCurrencySymbol(code);
  if (value === undefined || value === null || value === "") return `${sym}0`;
  const num = typeof value === "string" ? Number(value) : value;
  if (isNaN(num) || num === 0) return `${sym}0`;
  const sign = num < 0 ? "-" : "";
  const abs = Math.abs(num);
  const locale = code === "INR" ? "en-IN" : "en-US";
  const rounded = abs >= 100 ? Math.round(abs) : Math.round(abs * 100) / 100;
  return `${sign}${sym}${rounded.toLocaleString(locale)}`;
}

/**
 * Compact format in any display currency:
 * - INR: Cr / L / K
 * - Other currencies: B / M / K
 */
export function formatMoneyCompact(
  value: number | string | undefined | null,
  currency = "INR",
): string {
  const code = (currency || "INR").toUpperCase();
  if (code === "INR") return formatCompact(value);

  const sym = getCurrencySymbol(code);
  if (value === undefined || value === null || value === "") return `${sym}0`;
  const num = typeof value === "string" ? Number(value) : value;
  if (isNaN(num) || num === 0) return `${sym}0`;

  const sign = num < 0 ? "-" : "";
  const abs = Math.abs(num);
  if (abs >= 1_000_000_000) {
    return `${sign}${sym}${(abs / 1_000_000_000).toFixed(1)}B`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${sym}${(abs / 1_000_000).toFixed(1)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}${sym}${(abs / 1_000).toFixed(1)}K`;
  }
  return `${sign}${sym}${Math.round(abs).toLocaleString("en-US")}`;
}

/**
 * Format numbers in Indian locale with comma separators
 * Examples: 100000 -> 1,00,000; 10000000 -> 1,00,00,000
 */
export function formatNumber(value: number | string | undefined | null): string {
  if (value === undefined || value === null || value === "") return "0";
  const num = typeof value === "string" ? Number(value) : value;
  if (isNaN(num)) return "0";
  return num.toLocaleString("en-IN");
}

/**
 * Format currency in Indian locale with ₹ symbol
 * Examples: 100000 -> ₹1,00,000; -50000 -> -₹50,000
 */
export function formatCurrency(value: number | string | undefined | null): string {
  if (value === undefined || value === null || value === "") return "₹0";
  const num = typeof value === "string" ? Number(value) : value;
  if (isNaN(num) || num === 0) return "₹0";
  const sign = num < 0 ? "-" : "";
  return `${sign}₹${Math.abs(num).toLocaleString("en-IN")}`;
}

/**
 * Format large numbers into compact Indian format (Lakhs/Crores)
 * Examples: 100000 -> ₹1.0L; -150000 -> -₹1.5L; 10000000 -> ₹1.0Cr
 */
export function formatCompact(value: number | string | undefined | null): string {
  if (value === undefined || value === null || value === "") return "₹0";
  const num = typeof value === "string" ? Number(value) : value;
  if (isNaN(num)) return "₹0";
  if (num === 0) return "₹0";

  const sign = num < 0 ? "-" : "";
  const abs = Math.abs(num);
  if (abs >= 10000000) {
    return `${sign}₹${(abs / 10000000).toFixed(1)}Cr`;
  }
  if (abs >= 100000) {
    return `${sign}₹${(abs / 100000).toFixed(1)}L`;
  }
  if (abs >= 1000) {
    return `${sign}₹${(abs / 1000).toFixed(1)}K`;
  }
  return `${sign}₹${abs.toLocaleString("en-IN")}`;
}

/**
 * Format compact with full number on hover context
 * Returns both display and full formatted string
 */
export function formatCompactWithFull(value: number | string | undefined | null): { display: string; full: string } {
  return {
    display: formatCompact(value),
    full: formatCurrency(value),
  };
}

/**
 * Format percentage values
 */
export function formatPercent(value: number | string | undefined | null): string {
  if (value === undefined || value === null || value === "") return "0%";
  const num = typeof value === "string" ? Number(value) : value;
  if (isNaN(num)) return "0%";
  return `${num.toFixed(1)}%`;
}

/**
 * Parse a formatted number string back to number
 * Removes commas and ₹ symbol
 */
export function parseFormattedNumber(value: string): number {
  return Number(value.replace(/[₹,]/g, ""));
}
