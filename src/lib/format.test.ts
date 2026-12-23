import { describe, it, expect } from "vitest";
import {
  formatNumber,
  formatCurrency,
  formatCompact,
  formatPercent,
  parseFormattedNumber,
  formatCompactWithFull,
  convertFromINR,
  convertToINR,
  convertCurrency,
  formatMoney,
  formatMoneyCompact,
} from "./format";

describe("formatNumber", () => {
  it("formats integers with Indian locale separators", () => {
    expect(formatNumber(100000)).toBe("1,00,000");
    expect(formatNumber(10000000)).toBe("1,00,00,000");
  });

  it("formats small numbers without separators", () => {
    expect(formatNumber(999)).toBe("999");
  });

  it("handles zero", () => {
    expect(formatNumber(0)).toBe("0");
  });

  it("handles string input", () => {
    expect(formatNumber("100000")).toBe("1,00,000");
  });

  it("returns '0' for null/undefined/empty", () => {
    expect(formatNumber(null)).toBe("0");
    expect(formatNumber(undefined)).toBe("0");
    expect(formatNumber("")).toBe("0");
  });

  it("returns '0' for NaN strings", () => {
    expect(formatNumber("abc")).toBe("0");
  });

  it("handles negative numbers", () => {
    const result = formatNumber(-100000);
    expect(result).toContain("1,00,000");
    expect(result).toContain("-");
  });
});

describe("formatCurrency", () => {
  it("prefixes with ₹ symbol", () => {
    expect(formatCurrency(100000)).toBe("₹1,00,000");
  });

  it("handles zero", () => {
    expect(formatCurrency(0)).toBe("₹0");
  });

  it("handles null/undefined", () => {
    expect(formatCurrency(null)).toBe("₹0");
    expect(formatCurrency(undefined)).toBe("₹0");
  });

  it("places minus sign before rupee symbol on negative amounts", () => {
    expect(formatCurrency(-50000)).toBe("-₹50,000");
  });
});

describe("formatCompact", () => {
  it("formats crores", () => {
    expect(formatCompact(10000000)).toBe("₹1.0Cr");
    expect(formatCompact(50000000)).toBe("₹5.0Cr");
  });

  it("formats lakhs", () => {
    expect(formatCompact(100000)).toBe("₹1.0L");
    expect(formatCompact(500000)).toBe("₹5.0L");
  });

  it("formats thousands", () => {
    expect(formatCompact(1000)).toBe("₹1.0K");
    expect(formatCompact(5000)).toBe("₹5.0K");
  });

  it("formats small numbers without suffix", () => {
    expect(formatCompact(500)).toBe("₹500");
  });

  it("handles zero", () => {
    expect(formatCompact(0)).toBe("₹0");
  });

  it("handles null/undefined", () => {
    expect(formatCompact(null)).toBe("₹0");
    expect(formatCompact(undefined)).toBe("₹0");
  });

  it("handles negative compact values with leading minus sign", () => {
    expect(formatCompact(-20000000)).toBe("-₹2.0Cr");
    expect(formatCompact(-150000)).toBe("-₹1.5L");
    expect(formatCompact(-500)).toBe("-₹500");
  });

  it("handles string input", () => {
    expect(formatCompact("10000000")).toBe("₹1.0Cr");
  });
});

describe("formatCompactWithFull", () => {
  it("returns both display and full format", () => {
    const result = formatCompactWithFull(10000000);
    expect(result.display).toBe("₹1.0Cr");
    expect(result.full).toBe("₹1,00,00,000");
  });
});

describe("formatPercent", () => {
  it("formats with one decimal and % suffix", () => {
    expect(formatPercent(12.5)).toBe("12.5%");
    expect(formatPercent(0)).toBe("0.0%");
  });

  it("handles string input", () => {
    expect(formatPercent("8.75")).toBe("8.8%");
  });

  it("returns '0%' for null/undefined", () => {
    expect(formatPercent(null)).toBe("0%");
    expect(formatPercent(undefined)).toBe("0%");
  });

  it("returns '0%' for NaN strings", () => {
    expect(formatPercent("abc")).toBe("0%");
  });
});

describe("parseFormattedNumber", () => {
  it("parses Indian-formatted currency string", () => {
    expect(parseFormattedNumber("₹1,00,000")).toBe(100000);
    expect(parseFormattedNumber("₹1,00,00,000")).toBe(10000000);
  });

  it("parses plain comma-separated numbers", () => {
    expect(parseFormattedNumber("1,000")).toBe(1000);
    expect(parseFormattedNumber("10,000")).toBe(10000);
  });

  it("parses numbers without formatting", () => {
    expect(parseFormattedNumber("12345")).toBe(12345);
  });

  it("handles decimal values", () => {
    expect(parseFormattedNumber("1,234.56")).toBe(1234.56);
  });
});

describe("multi-currency formatting", () => {
  it("converts INR to target currencies using inrPerUnit rates", () => {
    const rates = { INR: 1, HKD: 12, USD: 84 };
    expect(convertFromINR(1_200_000, "HKD", rates)).toBe(100_000);
    expect(convertFromINR(840_000, "USD", rates)).toBe(10_000);
    expect(convertFromINR(500_000, "INR", rates)).toBe(500_000);
  });

  it("formats full money amounts with proper locale grouping and minus sign", () => {
    expect(formatMoney(100_000, "INR")).toBe("₹1,00,000");
    expect(formatMoney(100_000, "USD")).toBe("$100,000");
    expect(formatMoney(-12_500, "HKD")).toBe("-HK$12,500");
  });

  it("formats compact money with Cr/L for INR and M/K for foreign currencies", () => {
    expect(formatMoneyCompact(15_000_000, "INR")).toBe("₹1.5Cr");
    expect(formatMoneyCompact(15_000_000, "HKD")).toBe("HK$15.0M");
    expect(formatMoneyCompact(-250_000, "USD")).toBe("-$250.0K");
    expect(formatMoneyCompact(2_500_000_000, "THB")).toBe("฿2.5B");
  });

  it("converts to INR and between arbitrary currencies", () => {
    const rates = { INR: 1, HKD: 12, USD: 84, SGD: 63 };
    expect(convertToINR(10_000, "USD", rates)).toBe(840_000);
    expect(convertToINR(50_000, "INR", rates)).toBe(50_000);
    expect(convertCurrency(10_000, "USD", "HKD", rates)).toBe(70_000);
    expect(convertCurrency(10_000, "USD", "USD", rates)).toBe(10_000);
    expect(convertCurrency(4_000, "SGD", "USD", rates)).toBe(3_000);
  });
});
