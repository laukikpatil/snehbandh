import { describe, expect, it } from "vitest";
import en from "./dictionaries/en.json";
import mr from "./dictionaries/mr.json";
import { swapLocale } from "./config";
import { withFallback } from "./withFallback";

// The Marathi draft must cover every public page, use only keys that exist in
// English (English is the source of truth), and keep lists the same length.

type Tree = Record<string, unknown>;
const isObject = (value: unknown): value is Tree => typeof value === "object" && value !== null && !Array.isArray(value);

/** Every place where `translation` does not match the shape of `english`. */
function shapeProblems(english: unknown, translation: unknown, path = ""): string[] {
  if (Array.isArray(english)) {
    if (!Array.isArray(translation)) return [`${path} should be a list`];
    if (translation.length !== english.length) return [`${path} has ${translation.length} items, English has ${english.length}`];
    return english.flatMap((item, i) => shapeProblems(item, translation[i], `${path}[${i}]`));
  }
  if (isObject(english)) {
    if (!isObject(translation)) return [`${path} should be a group`];
    return Object.keys(translation).flatMap((key) =>
      key in english ? shapeProblems(english[key], translation[key], `${path}.${key}`) : [`${path}.${key} is not in English`],
    );
  }
  return typeof translation === typeof english ? [] : [`${path} should be text`];
}

/** Keys English has under `english` that the translation leaves out. */
function missing(english: unknown, translation: unknown, path = ""): string[] {
  if (isObject(english)) {
    if (!isObject(translation)) return [path];
    return Object.keys(english).flatMap((key) => missing(english[key], translation[key], `${path}.${key}`));
  }
  if (Array.isArray(english)) {
    return Array.isArray(translation) ? english.flatMap((item, i) => missing(item, translation[i], `${path}[${i}]`)) : [path];
  }
  return translation === undefined ? [path] : [];
}

// Sections staff or the NGO inbox read; these stay in English.
const englishOnly = new Set(["admin", "enquiryEmail", "visitEmail", "volunteerEmail", "address"]);

describe("the Marathi draft", () => {
  it("uses only English keys, with lists of the same length", () => {
    expect(shapeProblems(en, mr)).toEqual([]);
  });

  it("translates every public page completely", () => {
    const publicSections = Object.keys(en).filter((key) => !englishOnly.has(key));
    const gaps = publicSections.flatMap((key) => missing((en as Tree)[key], (mr as Tree)[key], key));
    expect(gaps).toEqual([]);
  });

  it("keeps the questions' page links the same as in English", () => {
    expect(mr.faq.items.map((item) => ("path" in item ? item.path : null))).toEqual(
      en.faq.items.map((item) => ("path" in item ? item.path : null)),
    );
  });
});

describe("withFallback", () => {
  it("uses the translation where there is one and English elsewhere", () => {
    const merged = withFallback(en, mr);
    expect(merged.nav.home).toBe("मुख्यपृष्ठ");
    expect(merged.admin.nav.today).toBe("Today");
    expect(merged.address.lines).toEqual(en.address.lines);
  });
});

describe("swapLocale", () => {
  it("swaps the language in an address", () => {
    expect(swapLocale("/en/rooms", "mr")).toBe("/mr/rooms");
    expect(swapLocale("/mr", "en")).toBe("/en");
    expect(swapLocale("/en/faq/", "mr")).toBe("/mr/faq");
  });
});
