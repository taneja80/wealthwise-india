# Design: NRI Multi-Currency Inputs, INR/USD Calculation Base & Flexible Asset Classes

**Date:** 2026-12-22  
**Status:** Approved

## 1. Intent & Why
WealthWise serves Non-Resident Indians (NRIs) who earn income, pay expenses, carry liabilities, and hold assets across multiple countries and currencies, using asset classes beyond standard domestic Indian categories (e.g., 401k/MPF/CPF pensions, RSUs/ESOPs, Crypto, global ETFs, overseas real estate, or custom assets).

Previously:
- `FinancialProfile` was hardcoded to INR (`₹`) with 5 fixed asset fields.
- `AssetPage` (Holdings) supported 10 currencies for value/cost basis, left `monthlySip` in INR, and locked asset classes to a 6-value PostgreSQL enum.
- Many pages (`CashFlowPage`, `GoalsPage`, `AllocationPage`, `WhatIfPage`, `ExpensesPage`, `RecurringPage`, `FamilyPage`, `SIPCalculatorPage`, `EMICalculatorPage`) hardcoded `₹` formatting and INR-sized sliders/inputs.

This feature lets NRIs enter financial details in any of 15 curated NRI currencies and any asset class (11 NRI presets + free-text Custom), while choosing **INR or USD** as a single consistent calculation and reporting base currency across the app.

## 2. Goals, Non-Goals & Anti-Goals
**Goals:**
- Support **15 curated NRI currencies** for input: `INR, USD, SGD, HKD, AUD, CAD, EUR, GBP, JPY, CNY, AED, MYR, CHF, SAR, THB`.
- Provide **per-field / line-item currency** entry on Financial Profile (income, expenses, emergency fund, liabilities, assets) and on Holdings (including `monthlySip` in the holding's currency).
- Provide a clean **`INR (₹) | USD ($)` Calculation & Reporting Base** switch synced across Profile Setup, Financial Profile, and the Navigation sidebar.
- Allow **any asset class**: 11 NRI-relevant preset classes plus a free-text **Custom** asset class (with selectable core risk bucket for the optimizer) in Financial Profile, Holdings, and Import.
- Ensure app-wide INR/USD consistency across secondary input pages (`GoalsPage`, `ExpensesPage`, `RecurringPage`, `FamilyPage`, `RetirementPage`, `WhatIfPage`, `SIPCalculatorPage`, `EMICalculatorPage`) via base conversion (`fromINR` on load, `toINR` on save).
- Keep Indian Tax strictly in INR (statutory slabs) while protecting NRI/OCI users from taxing foreign salaries under Indian slabs.
- Preserve 100% backward compatibility with existing INR-only profiles, legacy holdings, v1 JSON backups, and historical net-worth snapshots.

**Non-Goals:**
- Multi-currency tax jurisdiction engines.
- Replacing the 6-class CAPM correlation matrix or goal allocation templates with arbitrary user-supplied covariance matrices.
- Adding per-line-item 15-currency native storage columns to `goals`, `expense_breakdown`, `recurring_transactions`, or `family_members`.

**Anti-Goals:**
- Batch-rewriting stored DB tables on every INR ↔ USD toggle (would introduce FX drift and break snapshots/tax).
- Overwriting `financial_profiles.currencyEntries` when partial settings (like `inflationScenario`) are updated.
- Breaking existing tests or v1 JSON backup restore.

## 3. Approaches Considered
1. **Approach 1 (Chosen): Native line-items + canonical INR storage + instant INR/USD base lens + NRI asset classes mapped to core risk buckets.** Preserves native amounts/currencies in JSONB (`financial_profiles.currencyEntries`) and native columns (`asset_holdings.nativeMonthlySip`, `asset_holdings.assetClassLabel`), converts to canonical INR on save via live FX rates (with FX refresh), and renders consistently in INR or USD.
2. **Approach 2 (Rejected): Free-form `assetClass` across all DB enums & CAPM.** Heavier migration across multiple tables with generic default volatility/correlation assumptions for custom classes.

### Confirmed Decisions
- **Financial Profile entry:** Per-field / line-item currency across 15 curated NRI currencies.
- **Secondary input pages:** Option A — operate in active base currency (`INR | USD`) with `fromINR` on load and `toINR` on save (no DB schema changes on those 5 tables).
- **Global reporting switcher:** Option A — simplify global calculation & reporting switcher to **`INR (₹) | USD ($)`** (legacy saved non-INR/USD display currencies normalize cleanly to `USD`).
- **Dashboard allocation chart:** Group by `assetClassLabel` (case-insensitive) and fall back to `financial_profiles.currencyEntries.assetItems` when the user has no individual holdings yet.
- **Import page:** Included with preset + custom asset class picker and `nativeMonthlySip`.
- **FX refresh & P&L:** Refreshing FX re-converts `nativeCurrentValue` (for manual holdings), `nativeInvestedAmount`, and `nativeMonthlySip` at live rates; `netWorth.snapshot` also runs best-effort FX refresh on its 15-minute throttle.
- **Calculators:** `SIPCalculatorPage` and `EMICalculatorPage` follow the INR/USD base toggle with USD-sensible defaults/ranges.
- **Indian Tax (`TaxPage` / `tax-router.ts`):** Strictly INR; NRI/OCI users with multi-currency income default to INR-denominated income items with a manual override input and optional USD equivalent note.

## 4. Data Model & Contracts
- `financial_profiles.currencyEntries` (`jsonb`, nullable): `{ version: 1, fxUpdatedAt, incomeItems, expenseItems, emergencyFundItems, liabilityItems, assetItems }`. Existing numeric columns remain canonical INR totals derived server-side on save.
- `asset_holdings.assetClassLabel` (`varchar(80)`, nullable): exact preset or custom asset class label.
- `asset_holdings.nativeMonthlySip` (`numeric(15, 2)`, nullable): holding's monthly SIP in `asset_holdings.currency`.
- `contracts/constants.ts`: 15 `SUPPORTED_CURRENCIES`, `CALCULATION_BASE_CURRENCIES`, `normalizeBaseCurrency`, `CORE_ASSET_CLASSES`, `ASSET_CLASS_PRESETS` (11 presets), `resolveAssetClassLabel`, `findAssetClassPreset`.
- `contracts/financial-profile.ts`: `computeFinancialProfileTotalsInr`, `hydrateLegacyFinancialProfileEntries`, `computeIndiaTaxableAnnualIncomeInr`.

## 5. Rollout & Verification
Implemented via versioned Drizzle migration `0009_nri_multicurrency_asset_classes.sql`, shared contracts + helpers, server router updates, reusable `<AssetClassSelect />`, redesigned `FinancialProfile`, updated `AssetPage`/`ImportPage`/`Dashboard`, and base-currency alignment across all remaining pages. Verified via `npm test`, `npm run check`, `npm run lint`, and `npm run build`.
