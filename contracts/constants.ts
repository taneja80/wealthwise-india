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
  { code: "INR", symbol: "₹", label: "INR (₹)" },
  { code: "USD", symbol: "$", label: "USD ($)" },
  { code: "HKD", symbol: "HK$", label: "HKD (HK$)" },
  { code: "SGD", symbol: "S$", label: "SGD (S$)" },
  { code: "AED", symbol: "AED ", label: "AED" },
  { code: "GBP", symbol: "£", label: "GBP (£)" },
  { code: "EUR", symbol: "€", label: "EUR (€)" },
  { code: "THB", symbol: "฿", label: "THB (฿)" },
  { code: "CAD", symbol: "C$", label: "CAD (C$)" },
  { code: "AUD", symbol: "A$", label: "AUD (A$)" },
] as const;

export type SupportedCurrencyCode = (typeof SUPPORTED_CURRENCIES)[number]["code"];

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
