import { describe, expect, it } from "vitest";
import { defaultLocale, isLocale, locales, pickLocale } from "./config";

describe("isLocale", () => {
  it("accepts supported languages and rejects others", () => {
    expect(isLocale("en")).toBe(true);
    expect(isLocale("fr")).toBe(false);
    expect(isLocale("")).toBe(false);
  });
});

describe("pickLocale", () => {
  it("falls back to the default when the header is missing or unsupported", () => {
    expect(pickLocale(null)).toBe(defaultLocale);
    expect(pickLocale("")).toBe(defaultLocale);
    expect(pickLocale("fr-FR,de;q=0.8")).toBe(defaultLocale);
  });

  it("matches regional variants to the base language", () => {
    expect(pickLocale("en-IN,hi;q=0.9")).toBe("en");
  });

  it("ignores malformed and zero-weight entries", () => {
    expect(pickLocale("en;q=0, ;q=abc")).toBe(defaultLocale);
  });

  it("always returns a supported language", () => {
    expect(locales).toContain(pickLocale("mr-IN,mr;q=0.9,en;q=0.5"));
  });

  it("does not offer a draft translation automatically", () => {
    expect(pickLocale("mr-IN,mr;q=0.9")).toBe("en");
  });
});
