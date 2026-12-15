import { describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { resolvePublicDistPath } from "./vite";
import { buildExpenseRows } from "../expense-router";

describe("resolvePublicDistPath", () => {
  it("resolves ./public when running from bundled dist/server.js", () => {
    const root = mkdtempSync(path.join(tmpdir(), "ww-vite-bundled-"));
    try {
      const distDir = path.join(root, "dist");
      const publicDir = path.join(distDir, "public");
      mkdirSync(publicDir, { recursive: true });
      writeFileSync(path.join(publicDir, "index.html"), "<html></html>");

      expect(resolvePublicDistPath(distDir, root)).toBe(publicDir);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("resolves ../../dist/public when running unbundled from server/lib", () => {
    const root = mkdtempSync(path.join(tmpdir(), "ww-vite-src-"));
    try {
      const serverLibDir = path.join(root, "server", "lib");
      const publicDir = path.join(root, "dist", "public");
      mkdirSync(serverLibDir, { recursive: true });
      mkdirSync(publicDir, { recursive: true });
      writeFileSync(path.join(publicDir, "index.html"), "<html></html>");

      expect(resolvePublicDistPath(serverLibDir, root)).toBe(publicDir);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("migration 0003_password_reset_tokens", () => {
  it("guards REVOKE statements against missing Supabase roles", () => {
    const sqlPath = path.resolve(
      import.meta.dirname,
      "../../db/migrations/0003_password_reset_tokens.sql",
    );
    const sql = readFileSync(sqlPath, "utf8");
    expect(sql).toContain("pg_roles");
    expect(sql).not.toMatch(/^REVOKE ALL ON TABLE "password_reset_tokens" FROM anon, authenticated;/m);
  });
});

describe("buildExpenseRows", () => {
  it("filters out zero-amount categories so Drizzle insert is never called with []", () => {
    const rows = buildExpenseRows(42, "2026-12", [
      { category: "rent", amount: 0 },
      { category: "groceries", amount: 0 },
    ]);
    expect(rows).toEqual([]);

    const mixed = buildExpenseRows(42, "2026-12", [
      { category: "rent", amount: 25000, notes: "Flat" },
      { category: "groceries", amount: 0 },
    ]);
    expect(mixed).toEqual([
      {
        userId: 42,
        category: "rent",
        amount: "25000",
        month: "2026-12",
        notes: "Flat",
      },
    ]);
  });
});
