import "server-only";
import type { Locale } from "./config";
import type en from "./dictionaries/en.json";
import { withFallback } from "./withFallback";

// English is the source of truth. Another language may leave keys out (the
// staff screens and staff emails stay in English); those fall back to English.
export type Dictionary = typeof en;

const english = () => import("./dictionaries/en.json").then((module) => module.default);

const dictionaries: Record<Locale, () => Promise<Dictionary>> = {
  en: english,
  mr: async () => withFallback(await english(), (await import("./dictionaries/mr.json")).default),
};

export const getDictionary = (locale: Locale): Promise<Dictionary> => dictionaries[locale]();
