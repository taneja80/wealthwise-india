export const LocalSession = {
  cookieName: "local_sid",
  maxAgeMs: 30 * 24 * 60 * 60 * 1000, // 30 days
} as const;

export const ErrorMessages = {
  unauthenticated: "Authentication required",
  insufficientRole: "Insufficient permissions",
} as const;

export const Paths = {
  login: "/login",
} as const;

export const SUPPORTED_CURRENCIES = [
  { code: "INR", symbol: "₹", label: "INR (₹)", name: "Indian Rupee" },
  { code: "USD", symbol: "$", label: "USD ($)", name: "US Dollar" },
  { code: "SGD", symbol: "S$", label: "SGD (S$)", name: "Singapore Dollar" },
  { code: "HKD", symbol: "HK$", label: "HKD (HK$)", name: "Hong Kong Dollar" },
  { code: "AUD", symbol: "A$", label: "AUD (A$)", name: "Australian Dollar" },
  { code: "CAD", symbol: "C$", label: "CAD (C$)", name: "Canadian Dollar" },
  { code: "EUR", symbol: "€", label: "EUR (€)", name: "Euro" },
  { code: "GBP", symbol: "£", label: "GBP (£)", name: "British Pound" },
  { code: "JPY", symbol: "¥", label: "JPY (¥)", name: "Japanese Yen" },
  { code: "CNY", symbol: "CN¥", label: "CNY (CN¥)", name: "Chinese Yuan" },
  { code: "AED", symbol: "AED ", label: "AED", name: "UAE Dirham" },
  { code: "MYR", symbol: "RM", label: "MYR (RM)", name: "Malaysian Ringgit" },
  { code: "CHF", symbol: "CHF ", label: "CHF", name: "Swiss Franc" },
  { code: "SAR", symbol: "SAR ", label: "SAR", name: "Saudi Riyal" },
  { code: "THB", symbol: "฿", label: "THB (฿)", name: "Thai Baht" },
] as const;

export type SupportedCurrencyCode = (typeof SUPPORTED_CURRENCIES)[number]["code"];

export const SUPPORTED_CURRENCY_CODES = new Set<string>(
  SUPPORTED_CURRENCIES.map((c) => c.code),
);

export const CALCULATION_BASE_CURRENCIES = ["INR", "USD"] as const;
export type CalculationBaseCurrency = (typeof CALCULATION_BASE_CURRENCIES)[number];

/**
 * Normalize any saved or requested display currency into the supported calculation base (`INR | USD`).
 * - Empty/null/invalid -> `"INR"`
 * - `"INR"` -> `"INR"`
 * - `"USD"` or any other supported 3-letter currency (legacy preferences like `"HKD"`/`"SGD"`) -> `"USD"`
 */
export function normalizeBaseCurrency(code?: string | null): CalculationBaseCurrency {
  if (!code) return "INR";
  const normalized = code.trim().toUpperCase();
  if (!normalized || normalized === "INR") return "INR";
  if (normalized === "USD") return "USD";
  if (SUPPORTED_CURRENCY_CODES.has(normalized) || /^[A-Z]{3}$/.test(normalized)) {
    return "USD";
  }
  return "INR";
}

export const CORE_ASSET_CLASSES = [
  "equity",
  "debt",
  "gold",
  "real_estate",
  "liquid",
  "international",
] as const;

export type CoreAssetClass = (typeof CORE_ASSET_CLASSES)[number];

export const CORE_ASSET_CLASS_LABELS: Record<CoreAssetClass, string> = {
  equity: "Indian Equity / Stocks / MFs",
  debt: "Fixed Income / FD / Bonds",
  gold: "Gold / Precious Metals",
  real_estate: "Real Estate / REITs",
  liquid: "Cash / Savings / Liquid",
  international: "International Equity / Global ETFs",
};

export type TaxTreatmentValue =
  | "equity_ltcg"
  | "debt_interest"
  | "debt_ltcg"
  | "gold_ltcg"
  | "real_estate_ltcg"
  | "tax_free"
  | "epf_tax_deferred";

export type AssetClassPreset = {
  id: string;
  label: string;
  coreBucket: CoreAssetClass;
  defaultReturn: number;
  defaultTax: TaxTreatmentValue;
  color: string;
};

export const ASSET_CLASS_PRESETS: readonly AssetClassPreset[] = [
  {
    id: "equity",
    label: "Indian Equity / Stocks / MFs",
    coreBucket: "equity",
    defaultReturn: 12,
    defaultTax: "equity_ltcg",
    color: "#1a2744",
  },
  {
    id: "international",
    label: "International Equity / Global ETFs",
    coreBucket: "international",
    defaultReturn: 11,
    defaultTax: "debt_ltcg",
    color: "#8b5cf6",
  },
  {
    id: "debt",
    label: "Fixed Income / FD / Bonds",
    coreBucket: "debt",
    defaultReturn: 7,
    defaultTax: "debt_interest",
    color: "#d4a843",
  },
  {
    id: "pension",
    label: "Pension / EPF / 401k / MPF / CPF",
    coreBucket: "debt",
    defaultReturn: 7.5,
    defaultTax: "epf_tax_deferred",
    color: "#0ea5e9",
  },
  {
    id: "real_estate",
    label: "Real Estate / REITs",
    coreBucket: "real_estate",
    defaultReturn: 10,
    defaultTax: "real_estate_ltcg",
    color: "#10b981",
  },
  {
    id: "gold",
    label: "Gold / Precious Metals / SGB",
    coreBucket: "gold",
    defaultReturn: 8,
    defaultTax: "gold_ltcg",
    color: "#f59e0b",
  },
  {
    id: "liquid",
    label: "Cash / Savings / Money Market",
    coreBucket: "liquid",
    defaultReturn: 4,
    defaultTax: "debt_interest",
    color: "#3b82f6",
  },
  {
    id: "rsu_esop",
    label: "RSUs / ESOPs / Employer Stock",
    coreBucket: "international",
    defaultReturn: 12,
    defaultTax: "equity_ltcg",
    color: "#ec4899",
  },
  {
    id: "crypto",
    label: "Crypto / Digital Assets",
    coreBucket: "international",
    defaultReturn: 15,
    defaultTax: "debt_ltcg",
    color: "#f97316",
  },
  {
    id: "alternatives",
    label: "Private Equity / Alternatives",
    coreBucket: "equity",
    defaultReturn: 14,
    defaultTax: "equity_ltcg",
    color: "#14b8a6",
  },
  {
    id: "commodities",
    label: "Commodities",
    coreBucket: "gold",
    defaultReturn: 7,
    defaultTax: "gold_ltcg",
    color: "#84cc16",
  },
] as const;

export function resolveAssetClassLabel(
  assetClass: string,
  assetClassLabel?: string | null,
): string {
  const trimmed = assetClassLabel?.trim();
  if (trimmed) return trimmed;
  if (assetClass in CORE_ASSET_CLASS_LABELS) {
    return CORE_ASSET_CLASS_LABELS[assetClass as CoreAssetClass];
  }
  return assetClass.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function findAssetClassPreset(
  assetClass: string,
  assetClassLabel?: string | null,
): AssetClassPreset | undefined {
  const trimmed = assetClassLabel?.trim();
  if (trimmed) {
    const byLabel = ASSET_CLASS_PRESETS.find(
      (p) => p.label.toLowerCase() === trimmed.toLowerCase(),
    );
    if (byLabel) return byLabel;
    // Custom non-preset label should not match a preset fallback
    return undefined;
  }
  return ASSET_CLASS_PRESETS.find((p) => p.id === assetClass);
}

export const RESIDENCY_STATUSES = [
  { value: "resident", label: "Resident Indian (ROR)" },
  { value: "nri", label: "Non-Resident Indian (NRI)" },
  { value: "rnor", label: "Returning Indian (RNOR)" },
  { value: "oci", label: "OCI / Global Citizen" },
] as const;

export type ResidencyStatus = (typeof RESIDENCY_STATUSES)[number]["value"];

export const ACCOUNT_TYPES = [
  { value: "resident", label: "Resident (India)" },
  { value: "nre", label: "NRE (Repatriable)" },
  { value: "nro", label: "NRO (Non-Repatriable)" },
  { value: "offshore", label: "Offshore / Global" },
  { value: "pension", label: "Pension Wrapper (EPF / NPS / MPF / 401k)" },
] as const;

export type AccountType = (typeof ACCOUNT_TYPES)[number]["value"];

export const COUNTRIES = [
  { code: "IN", label: "India" },
  { code: "HK", label: "Hong Kong" },
  { code: "SG", label: "Singapore" },
  { code: "AE", label: "UAE" },
  { code: "US", label: "United States" },
  { code: "IE", label: "Ireland (UCITS)" },
  { code: "GB", label: "United Kingdom" },
  { code: "TH", label: "Thailand" },
  { code: "CA", label: "Canada" },
  { code: "AU", label: "Australia" },
  { code: "EU", label: "Europe" },
  { code: "OTHER", label: "Other" },
] as const;

export const COUNTRY_LABELS: Record<string, string> = Object.fromEntries(
  COUNTRIES.map((c) => [c.code, c.label]),
);

export const ACCOUNT_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  ACCOUNT_TYPES.map((a) => [a.value, a.label]),
);
