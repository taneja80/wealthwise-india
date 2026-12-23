import { z } from "zod";
import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { assetHoldings } from "@db/schema";
import { eq } from "drizzle-orm";
import { getINRRates } from "./currency-router";
import { resolveAssetClassLabel } from "@contracts/constants";

const UCITS_TICKER_RE = /\b(ucits|vwra|cspx|iwda|vuaa|vuag|eimi|swda|swrd|aggu|iglo|spyl|vusd)\b/i;

export type StatementFormat = "auto" | "ibkr" | "mfcentral" | "cas";

export type ParsedStatementRow = {
  instrument: string;
  nativeCurrentValue: number;
  nativeInvestedAmount?: number;
  monthlySip: number;
  currency: string;
  platform?: string;
  country: string;
  accountType: "resident" | "nre" | "nro" | "offshore" | "pension";
  units?: number;
  ticker?: string;
  terPercent?: number;
};

export type StatementParseResult = {
  detectedFormat: "ibkr" | "mfcentral" | "cas";
  rows: ParsedStatementRow[];
};

function parseLooseNumber(raw: string | undefined): number {
  if (!raw) return NaN;
  const cleaned = raw.replace(/[₹$€£฿,\s]/g, "").trim();
  if (!cleaned) return NaN;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
}

function inferCountryFromSymbolAndCurrency(symbol: string, currency: string): string {
  const sym = symbol.toUpperCase();
  const ccy = currency.toUpperCase();
  if (UCITS_TICKER_RE.test(sym)) return "IE";
  if (sym.endsWith(".HK") || ccy === "HKD") return "HK";
  if (sym.endsWith(".NS") || sym.endsWith(".BO") || ccy === "INR") return "IN";
  if (sym.endsWith(".SI") || ccy === "SGD") return "SG";
  if (sym.endsWith(".L") || ccy === "GBP") return "GB";
  if (ccy === "AED") return "AE";
  if (ccy === "EUR") return "EU";
  if (ccy === "CAD") return "CA";
  if (ccy === "AUD") return "AU";
  if (ccy === "THB") return "TH";
  return "US";
}

function parseIbkrStatement(lines: string[]): ParsedStatementRow[] {
  let headers: string[] | null = null;
  const rows: ParsedStatementRow[] = [];

  for (const rawLine of lines) {
    const cells = splitCsvLine(rawLine).map((c) => c.trim());
    if (cells.length < 4) continue;
    const section = cells[0]?.toLowerCase() ?? "";
    const discriminator = cells[1]?.toLowerCase() ?? "";

    if (section === "open positions" && discriminator === "header") {
      headers = cells.map((c) => c.toLowerCase());
      continue;
    }

    if (section === "open positions" && discriminator === "data" && headers) {
      const rowType = (cells[2] ?? "").toLowerCase();
      if (rowType && rowType !== "summary") continue;

      const idxOf = (names: string[]) => {
        for (const n of names) {
          const idx = headers!.findIndex((h) => h === n);
          if (idx >= 0) return idx;
        }
        return -1;
      };
      const ccyIdx = idxOf(["currency", "ccy"]);
      const symIdx = idxOf(["symbol", "description", "financial instrument"]);
      const qtyIdx = idxOf(["quantity", "qty", "position"]);
      const costIdx = idxOf(["cost basis", "cost price"]);
      const valIdx = idxOf(["value", "market value"]);

      const symbol = symIdx >= 0 ? (cells[symIdx] ?? "").trim() : "";
      if (!symbol || /^total$/i.test(symbol)) continue;

      const ccy = (ccyIdx >= 0 ? cells[ccyIdx] : "USD")?.toUpperCase() || "USD";
      const val = Math.abs(parseLooseNumber(valIdx >= 0 ? cells[valIdx] : undefined));
      if (!Number.isFinite(val) || val <= 0) continue;

      const qty = parseLooseNumber(qtyIdx >= 0 ? cells[qtyIdx] : undefined);
      const costBasisRaw = parseLooseNumber(costIdx >= 0 ? cells[costIdx] : undefined);
      const country = inferCountryFromSymbolAndCurrency(symbol, ccy);

      rows.push({
        instrument: sanitizeName(symbol),
        ticker: symbol.slice(0, 40),
        nativeCurrentValue: Math.round(val * 100) / 100,
        nativeInvestedAmount:
          Number.isFinite(costBasisRaw) && costBasisRaw > 0
            ? Math.round(Math.abs(costBasisRaw) * 100) / 100
            : undefined,
        monthlySip: 0,
        currency: ccy,
        platform: "Interactive Brokers",
        country,
        accountType: country === "IN" ? "resident" : "offshore",
        units: Number.isFinite(qty) && qty > 0 ? Math.round(qty * 10000) / 10000 : undefined,
      });
    }
  }

  return rows;
}

function parseMfCentralCsv(lines: string[]): ParsedStatementRow[] {
  if (lines.length < 2) return [];
  const delim = lines[0]!.includes("\t") ? "\t" : ",";
  const parseRow = (l: string) =>
    (delim === "\t" ? l.split("\t") : splitCsvLine(l)).map((c) => c.trim());

  const headerIdx = lines.findIndex((line) => {
    const lower = line.toLowerCase();
    return (
      (lower.includes("scheme") || lower.includes("fund") || lower.includes("instrument")) &&
      (lower.includes("value") || lower.includes("invested") || lower.includes("units"))
    );
  });
  if (headerIdx < 0) return [];

  const headers = parseRow(lines[headerIdx]!).map((h) => h.toLowerCase());
  const findCol = (patterns: string[]) => {
    for (const p of patterns) {
      const exact = headers.findIndex((h) => h === p);
      if (exact >= 0) return exact;
    }
    for (const p of patterns) {
      const partial = headers.findIndex((h) => h.includes(p));
      if (partial >= 0) return partial;
    }
    return -1;
  };

  const nameCol = findCol(["scheme name", "fund name", "instrument", "scheme", "fund"]);
  const valCol = findCol(["current value", "market value", "valuation", "value"]);
  const invCol = findCol(["invested value", "invested amount", "cost value", "invested"]);
  const unitsCol = findCol(["units", "quantity"]);
  const sipCol = findCol(["monthly sip", "sip"]);
  const platformCol = findCol(["platform", "broker", "rta"]);
  const terCol = findCol(["ter", "expense ratio"]);
  const ccyCol = findCol(["currency", "ccy"]);
  const countryCol = findCol(["country"]);
  const acctCol = findCol(["account type", "wrapper"]);

  if (nameCol < 0 || valCol < 0) return [];

  const validAccounts = new Set(["resident", "nre", "nro", "offshore", "pension"]);
  const rows: ParsedStatementRow[] = [];

  for (let i = headerIdx + 1; i < lines.length; i++) {
    const cells = parseRow(lines[i]!);
    const name = (cells[nameCol] ?? "").trim();
    if (!name || /^(total|grand total)/i.test(name)) continue;

    const val = parseLooseNumber(cells[valCol]);
    if (!Number.isFinite(val) || val <= 0) continue;

    const inv = invCol >= 0 ? parseLooseNumber(cells[invCol]) : NaN;
    const units = unitsCol >= 0 ? parseLooseNumber(cells[unitsCol]) : NaN;
    const sip = sipCol >= 0 ? parseLooseNumber(cells[sipCol]) : NaN;
    const ter = terCol >= 0 ? parseLooseNumber(cells[terCol]?.replace("%", "")) : NaN;
    const ccy = (ccyCol >= 0 && cells[ccyCol] ? cells[ccyCol]! : "INR").toUpperCase().slice(0, 8);
    const country = (countryCol >= 0 && cells[countryCol] ? cells[countryCol]! : ccy === "INR" ? "IN" : "US")
      .toUpperCase()
      .slice(0, 8);
    const rawAcct = acctCol >= 0 ? (cells[acctCol] ?? "").toLowerCase() : "";
    const accountType = (validAccounts.has(rawAcct)
      ? rawAcct
      : country === "IN"
        ? "resident"
        : "offshore") as ParsedStatementRow["accountType"];
    const platform =
      platformCol >= 0 && cells[platformCol] ? cells[platformCol]!.slice(0, 80) : "MFCentral";

    rows.push({
      instrument: sanitizeName(name),
      nativeCurrentValue: Math.round(val * 100) / 100,
      nativeInvestedAmount:
        Number.isFinite(inv) && inv > 0 ? Math.round(inv * 100) / 100 : undefined,
      monthlySip: Number.isFinite(sip) && sip > 0 ? Math.round(sip * 100) / 100 : 0,
      currency: ccy,
      platform,
      country,
      accountType,
      units: Number.isFinite(units) && units > 0 ? Math.round(units * 10000) / 10000 : undefined,
      terPercent:
        Number.isFinite(ter) && ter >= 0 && ter <= 10 ? Math.round(ter * 1000) / 1000 : undefined,
    });
  }

  return rows;
}

export function parseStatementText(
  text: string,
  format: StatementFormat = "auto",
): StatementParseResult {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const isIbkr =
    format === "ibkr" ||
    (format === "auto" && lines.some((l) => /^open positions,/i.test(l)));

  if (isIbkr) {
    const ibkrRows = parseIbkrStatement(lines);
    if (ibkrRows.length > 0 || format === "ibkr") {
      return { detectedFormat: "ibkr", rows: ibkrRows };
    }
  }

  const looksLikeMfCentral =
    format === "mfcentral" ||
    (format === "auto" &&
      lines.some((l) => {
        const lower = l.toLowerCase();
        return (
          (lower.includes("scheme") || lower.includes("fund") || lower.includes("instrument")) &&
          (lower.includes("invested") ||
            lower.includes("cost value") ||
            lower.includes("units") ||
            lower.includes("ter") ||
            lower.includes("platform"))
        );
      }));

  if (looksLikeMfCentral) {
    const mfRows = parseMfCentralCsv(lines);
    if (mfRows.length > 0 || format === "mfcentral") {
      return { detectedFormat: "mfcentral", rows: mfRows };
    }
  }

  const casRows = parseCASText(text);
  return {
    detectedFormat: "cas",
    rows: casRows.map((r) => ({
      instrument: r.instrument,
      nativeCurrentValue: Math.round(r.currentValue * 100) / 100,
      monthlySip: Math.round(r.monthlySip * 100) / 100,
      currency: "INR",
      country: "IN",
      accountType: "resident" as const,
    })),
  };
}

/**
 * Maps common CDSL CAS / Kfintech / CAMS scheme names to our asset classes + tax treatment.
 */
export function classifyScheme(schemeName: string): {
  assetClass: "equity" | "debt" | "gold" | "real_estate" | "liquid" | "international";
  taxTreatment: "equity_ltcg" | "debt_interest" | "debt_ltcg" | "gold_ltcg" | "real_estate_ltcg" | "tax_free" | "epf_tax_deferred";
  expectedReturn: number;
  riskScore: number;
} {
  const name = schemeName.toLowerCase();

  // Gold / Gold ETFs
  if (name.includes("gold") || name.includes("goldbees")) {
    return { assetClass: "gold", taxTreatment: "gold_ltcg", expectedReturn: 8, riskScore: 5 };
  }

  // International / Global
  if (
    name.includes("international") ||
    name.includes("global") ||
    name.includes("nasdaq") ||
    name.includes("us equity") ||
    name.includes("s&p 500") ||
    name.includes("world")
  ) {
    return { assetClass: "international", taxTreatment: "debt_ltcg", expectedReturn: 11, riskScore: 7 };
  }

  // Liquid / Money Market / Overnight
  if (
    name.includes("liquid") ||
    name.includes("money market") ||
    name.includes("overnight") ||
    name.includes("ultra short")
  ) {
    return { assetClass: "liquid", taxTreatment: "debt_interest", expectedReturn: 4, riskScore: 1 };
  }

  // Debt variants
  if (
    name.includes("debt") ||
    name.includes("bond") ||
    name.includes("gilt") ||
    name.includes("income") ||
    name.includes("fixed") ||
    name.includes("short duration") ||
    name.includes("medium duration") ||
    name.includes("long duration") ||
    name.includes("corporate bond") ||
    name.includes("banking & psu") ||
    name.includes("banking and psu") ||
    name.includes("credit risk") ||
    name.includes("dynamic bond") ||
    name.includes("floater")
  ) {
    return { assetClass: "debt", taxTreatment: "debt_ltcg", expectedReturn: 7, riskScore: 3 };
  }

  // EPF must be checked before PPF since "employees provident fund" contains "provident fund"
  if (name.includes("epf") || name.includes("employees provident")) {
    return { assetClass: "debt", taxTreatment: "epf_tax_deferred", expectedReturn: 8.25, riskScore: 1 };
  }
  // PPF / NPS
  if (name.includes("ppf") || name.includes("provident fund")) {
    return { assetClass: "debt", taxTreatment: "tax_free", expectedReturn: 7.1, riskScore: 1 };
  }

  // Hybrid / Balanced — classify as equity
  if (
    name.includes("hybrid") ||
    name.includes("balanced") ||
    name.includes("equity savings") ||
    name.includes("aggressive hybrid") ||
    name.includes("conservative hybrid")
  ) {
    return { assetClass: "equity", taxTreatment: "equity_ltcg", expectedReturn: 10, riskScore: 5 };
  }

  // REIT / InvIT
  if (name.includes("reit") || name.includes("invit") || name.includes("infrastructure investment trust")) {
    return { assetClass: "real_estate", taxTreatment: "real_estate_ltcg", expectedReturn: 10, riskScore: 5 };
  }

  // ELSS
  if (name.includes("elss") || name.includes("tax saver") || name.includes("tax saving")) {
    return { assetClass: "equity", taxTreatment: "equity_ltcg", expectedReturn: 13, riskScore: 7 };
  }

  // Default: Equity
  return { assetClass: "equity", taxTreatment: "equity_ltcg", expectedReturn: 12, riskScore: 6 };
}

/**
 * Split a single CSV line per RFC 4180 (handles quoted commas like "1,25,000" and "" quotes).
 */
export function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cells.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells;
}

/**
 * Parse CDSL CAS-style text (copied from PDF / email statement).
 *
 * Supported formats:
 * 1) CDSL CAS tabular: lines with scheme name, folio, units, nav, value
 * 2) Simple CSV/TSV: "scheme,value,sip" or "scheme\tvalue\tsip"
 * 3) One-per-line: "Scheme Name - ₹1,23,456"
 *
 * We try all heuristics and return parsed rows.
 */
export function parseCASText(text: string): Array<{
  instrument: string;
  currentValue: number;
  monthlySip: number;
}> {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const results: Array<{ instrument: string; currentValue: number; monthlySip: number }> = [];

  for (const line of lines) {
    // Skip obvious headers
    if (/^(scheme|fund|folio|name|instrument|asset)/i.test(line)) continue;
    if (/^[-=]+$/.test(line)) continue;

    // Strategy 1: "Scheme Name - ₹1,23,456" or "Scheme Name - 12345.67"
    const dashMatch = line.match(/^(.+?)\s*[-–—]\s*₹?\s*([\d,]+(?:\.\d{1,2})?)\s*$/);
    if (dashMatch) {
      const value = parseIndianNumber(dashMatch[2]);
      if (value > 0) {
        results.push({ instrument: sanitizeName(dashMatch[1]), currentValue: value, monthlySip: 0 });
        continue;
      }
    }

    // Strategy 2: CAS-style — scheme name followed by numbers (units, NAV, value)
    // "SBI Bluechip Fund - Growth    1234.567   45.6789   56,345.67"
    const casMatch = line.match(/^(.+?)\s{2,}([\d,.]+)\s+([\d,.]+)\s+([\d,.]+)/);
    if (casMatch) {
      // Last number is typically market value
      const value = parseIndianNumber(casMatch[4]);
      if (value > 0) {
        results.push({ instrument: sanitizeName(casMatch[1]), currentValue: value, monthlySip: 0 });
        continue;
      }
    }

    // Strategy 3: Trailing number after a name (single-value rows only);
    // tab-delimited or comma-delimited rows are handled by Strategy 4 below.
    if (!line.includes("\t")) {
      const trailingMatch = line.match(/^(.{3,}?)\s+(₹?\s*[\d,]+(?:\.\d{1,2})?)\s*$/);
      if (trailingMatch && !trailingMatch[1].trim().endsWith(",")) {
        const value = parseIndianNumber(trailingMatch[2]);
        if (value > 0) {
          results.push({ instrument: sanitizeName(trailingMatch[1]), currentValue: value, monthlySip: 0 });
          continue;
        }
      }
    }

    // Strategy 4: CSV/TSV with at least 2 columns
    // 2 cols: Name, Value | 3 cols: Name, Value, SIP | 4+ cols: Name, ..., Value
    const csvCells = line.includes("\t") ? line.split("\t") : splitCsvLine(line);
    if (csvCells.length >= 2) {
      const name = csvCells[0].trim();
      const valuePart =
        csvCells.length === 2 || csvCells.length === 3
          ? csvCells[1].trim()
          : csvCells[csvCells.length - 1].trim();
      const sipPart = csvCells.length === 3 ? csvCells[2].trim() : "0";

      const value = parseIndianNumber(valuePart);
      const sip = parseIndianNumber(sipPart);

      if (name.length > 2 && value > 0 && /^[-+]?₹?\s*[\d,]+(?:\.\d+)?$/.test(valuePart) && /^[-+]?₹?\s*[\d,]+(?:\.\d+)?$/.test(sipPart)) {
        results.push({ instrument: sanitizeName(name), currentValue: value, monthlySip: sip });
        continue;
      }
    }
  }

  return results;
}

/** Parse Indian-formatted numbers: "1,23,456.78" → 123456.78 */
export function parseIndianNumber(s: string): number {
  const cleaned = s.replace(/[₹\s]/g, "").replace(/,/g, "");
  const num = parseFloat(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

/** Sanitize scheme name: trim, limit length */
export function sanitizeName(s: string): string {
  return s.replace(/[-–—]+$/, "").trim().slice(0, 255);
}

// ---- Schema for structured CSV upload (pre-parsed on frontend) ----
const holdingRowSchema = z.object({
  instrument: z.string().min(1).max(255),
  currentValue: z.number().refine((v) => Number.isFinite(v) && v > 0, "Value must be positive"),
  monthlySip: z.number().refine((v) => Number.isFinite(v) && v >= 0, "SIP must be non-negative").default(0),
  assetClass: z
    .enum(["equity", "debt", "gold", "real_estate", "liquid", "international"])
    .optional(),
  expectedReturn: z
    .number()
    .refine(
      (v) => Number.isFinite(v) && v >= -100 && v <= 100,
      "Expected return must be between -100% and 100%",
    )
    .optional(),
  riskScore: z
    .number()
    .refine(
      (v) => Number.isFinite(v) && v >= 1 && v <= 10,
      "Risk score must be between 1 and 10",
    )
    .optional(),
  taxTreatment: z
    .enum(["equity_ltcg", "debt_interest", "debt_ltcg", "gold_ltcg", "real_estate_ltcg", "tax_free", "epf_tax_deferred"])
    .optional(),
  currency: z.string().trim().min(3).max(8).optional(),
  nativeCurrentValue: z.number().finite().positive().optional(),
  investedAmount: z.number().finite().min(0).optional(),
  nativeInvestedAmount: z.number().finite().min(0).optional(),
  platform: z.string().trim().max(80).optional(),
  country: z.string().trim().min(2).max(8).optional(),
  accountType: z.enum(["resident", "nre", "nro", "offshore", "pension"]).optional(),
  terPercent: z.number().finite().min(0).max(10).optional(),
  units: z.number().finite().positive().optional(),
  ticker: z.string().trim().max(40).optional(),
  assetClassLabel: z.string().trim().max(80).nullable().optional(),
  nativeMonthlySip: z.number().finite().min(0).optional(),
});

export const importRouter = createRouter({
  /**
   * Parse raw CAS / IBKR / MFCentral text and return structured holdings preview (not yet saved).
   */
  parseCAS: authedQuery
    .input(
      z.object({
        text: z.string().min(1).max(100_000),
        format: z.enum(["auto", "ibkr", "mfcentral", "cas"]).default("auto"),
      }),
    )
    .mutation(async ({ input }) => {
      const parsed = parseStatementText(input.text, input.format);
      const hasForeign = parsed.rows.some((r) => r.currency !== "INR");
      const inrRates = hasForeign ? await getINRRates() : { INR: 1 };

      // Auto-classify each holding & convert native currency to canonical INR
      return parsed.rows.map((row) => {
        const classification = classifyScheme(row.instrument);
        const fx = row.currency === "INR" ? 1 : (inrRates[row.currency] ?? 1);
        const currentValueInr = Math.round(row.nativeCurrentValue * fx * 100) / 100;
        const investedAmountInr =
          row.nativeInvestedAmount !== undefined
            ? Math.round(row.nativeInvestedAmount * fx * 100) / 100
            : undefined;
        const assetClass =
          row.country !== "IN" && classification.assetClass === "equity"
            ? ("international" as const)
            : classification.assetClass;

        return {
          instrument: row.instrument,
          currentValue: currentValueInr,
          nativeCurrentValue: row.nativeCurrentValue,
          investedAmount: investedAmountInr,
          nativeInvestedAmount: row.nativeInvestedAmount,
          monthlySip: Math.round(row.monthlySip * fx * 100) / 100,
          nativeMonthlySip: row.monthlySip,
          currency: row.currency,
          platform: row.platform,
          country: row.country,
          accountType: row.accountType,
          units: row.units,
          ticker: row.ticker,
          terPercent: row.terPercent,
          detectedFormat: parsed.detectedFormat,
          ...classification,
          assetClass,
          assetClassLabel: resolveAssetClassLabel(assetClass),
        };
      });
    }),

  /**
   * Bulk import holdings. Accepts pre-classified rows (from parseCAS preview + user edits).
   * Inserts all in a transaction. Rate limited.
   */
  bulkImport: authedQuery
    .input(
      z.object({
        holdings: z.array(holdingRowSchema).min(1).max(500),
        replaceExisting: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();

      const rows = input.holdings.map((row) => {
        const classification = classifyScheme(row.instrument);
        const ccy = (row.currency ?? "INR").toUpperCase();
        const assetClass = row.assetClass ?? classification.assetClass;
        return {
          userId: ctx.user.id,
          assetClass,
          assetClassLabel: row.assetClassLabel?.trim() || null,
          instrument: row.instrument,
          currentValue: String(row.currentValue),
          nativeCurrentValue: String(row.nativeCurrentValue ?? row.currentValue),
          investedAmount: row.investedAmount !== undefined ? String(row.investedAmount) : null,
          nativeInvestedAmount:
            row.nativeInvestedAmount !== undefined
              ? String(row.nativeInvestedAmount)
              : row.investedAmount !== undefined
                ? String(row.investedAmount)
                : null,
          monthlySip: String(row.monthlySip),
          nativeMonthlySip:
            row.nativeMonthlySip !== undefined
              ? String(row.nativeMonthlySip)
              : ccy === "INR"
                ? String(row.monthlySip)
                : null,
          expectedReturn: String(row.expectedReturn ?? classification.expectedReturn),
          riskScore: String(row.riskScore ?? classification.riskScore),
          taxTreatment: row.taxTreatment ?? classification.taxTreatment,
          currency: ccy,
          platform: row.platform ?? null,
          country: (row.country ?? (ccy === "INR" ? "IN" : "US")).toUpperCase(),
          accountType: row.accountType ?? (ccy === "INR" ? "resident" : "offshore"),
          terPercent: row.terPercent !== undefined ? String(row.terPercent) : null,
          units: row.units !== undefined ? String(row.units) : null,
          ticker: row.ticker ?? null,
        };
      });

      await db.transaction(async (tx) => {
        if (input.replaceExisting) {
          await tx.delete(assetHoldings).where(
            eq(assetHoldings.userId, ctx.user.id),
          );
        }

        if (rows.length > 0) {
          await tx.insert(assetHoldings).values(rows);
        }
      });

      return { success: true, imported: input.holdings.length };
    }),
});
