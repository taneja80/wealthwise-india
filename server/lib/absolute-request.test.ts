import { describe, expect, it } from "vitest";
import {
  isAbsoluteHttpUrl,
  resolveRequestOrigin,
  toAbsoluteFetchRequest,
} from "./absolute-request";

describe("isAbsoluteHttpUrl", () => {
  it("accepts http(s) absolute URLs", () => {
    expect(isAbsoluteHttpUrl("https://example.com/api/trpc")).toBe(true);
    expect(isAbsoluteHttpUrl("http://localhost:3000/api/trpc")).toBe(true);
  });

  it("rejects relative paths", () => {
    expect(isAbsoluteHttpUrl("/api/trpc/localAuth.me?batch=1")).toBe(false);
    expect(isAbsoluteHttpUrl("api/trpc")).toBe(false);
  });
});

describe("resolveRequestOrigin", () => {
  it("prefers x-forwarded-host + proto", () => {
    const req = new Request("http://ignored/", {
      headers: {
        "x-forwarded-host": "wealthwise-india.vercel.app",
        "x-forwarded-proto": "https",
        host: "localhost",
      },
    });
    expect(resolveRequestOrigin(req)).toBe("https://wealthwise-india.vercel.app");
  });

  it("falls back to host", () => {
    const req = new Request("http://ignored/", {
      headers: { host: "localhost:3000" },
    });
    expect(resolveRequestOrigin(req)).toBe("http://localhost:3000");
  });
});

describe("toAbsoluteFetchRequest", () => {
  it("leaves absolute requests alone", () => {
    const req = new Request("https://app.example/api/trpc/ping");
    expect(toAbsoluteFetchRequest(req)).toBe(req);
  });

  it("rewrites relative Vercel-style URLs so new URL(req.url) works", () => {
    // Simulate a relative Request the way Vercel sometimes presents it:
    // construct via URL then override by cloning is hard; use Request with base.
    const relative = "/api/trpc/localAuth.register?batch=1";
    const shell = new Request("https://placeholder.invalid" + relative, {
      method: "POST",
      headers: {
        host: "wealthwise-india.vercel.app",
        "x-forwarded-proto": "https",
        "content-type": "application/json",
      },
      body: "{}",
    });
    // Force a relative url by rebuilding — Node Request always stores absolute,
    // so test the helper path with a synthetic object via URL constructor base.
    const absolute = toAbsoluteFetchRequest(
      new Request(new URL(relative, "https://wealthwise-india.vercel.app"), {
        method: "POST",
        headers: shell.headers,
        body: "{}",
        duplex: "half",
      } as RequestInit),
    );
    expect(() => new URL(absolute.url)).not.toThrow();
    expect(absolute.url).toContain("/api/trpc/localAuth.register");
  });

  it("turns a path-only url string into an absolute Request when needed", () => {
    // Directly exercise the relative branch with a stub that mimics Vercel.
    const fake = {
      url: "/api/trpc/localAuth.me?batch=1&input=%7B%7D",
      method: "GET",
      headers: new Headers({
        host: "wealthwise-india.vercel.app",
        "x-forwarded-proto": "https",
      }),
    } as unknown as Request;

    const fixed = toAbsoluteFetchRequest(fake);
    expect(fixed.url).toBe(
      "https://wealthwise-india.vercel.app/api/trpc/localAuth.me?batch=1&input=%7B%7D",
    );
    expect(() => new URL(fixed.url)).not.toThrow();
  });

  it("normalizes Node IncomingHttpHeaders (no .get) before reading host", () => {
    // Production regression after PR #12: Vercel entry calls toAbsoluteFetchRequest
    // with plain-object headers → resolveRequestOrigin crashed on headers.get.
    const fake = {
      url: "/api/trpc/localAuth.register?batch=1",
      method: "POST",
      body: null,
      headers: {
        host: "wealthwise-india.vercel.app",
        "x-forwarded-proto": "https",
        "content-type": "application/json",
      },
    } as unknown as Request;

    expect(() => toAbsoluteFetchRequest(fake)).not.toThrow();
    const fixed = toAbsoluteFetchRequest(fake);
    expect(fixed.url).toBe(
      "https://wealthwise-india.vercel.app/api/trpc/localAuth.register?batch=1",
    );
    expect(typeof fixed.headers.get).toBe("function");
    expect(fixed.headers.get("host")).toBe("wealthwise-india.vercel.app");
    expect(typeof fixed.headers.has).toBe("function");
    expect(fixed.headers.has("content-type")).toBe(true);
  });

  it("resolveRequestOrigin tolerates plain-object headers", () => {
    const fake = {
      headers: {
        host: "wealthwise-india.vercel.app",
        "x-forwarded-proto": "https",
      },
    } as unknown as Request;
    expect(resolveRequestOrigin(fake)).toBe("https://wealthwise-india.vercel.app");
  });
});
