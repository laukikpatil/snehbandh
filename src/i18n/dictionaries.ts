import "server-only";
import type { Locale } from "./config";
import type en from "./dictionaries/en.json";

// English is the source of truth: every other language must have the same keys.
export type Dictionary = typeof en;

const dictionaries: Record<Locale, () => Promise<Dictionary>> = {
  en: () => import("./dictionaries/en.json").then((module) => module.default),
};

export const getDictionary = (locale: Locale): Promise<Dictionary> =>
  dictionaries[locale]();
