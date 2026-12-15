// Fills a translation's missing keys from English. Lists are taken whole
// from the translation, so a translated list must be complete.

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

function isObject(value: unknown): value is Record<string, Json> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function withFallback<T>(english: T, translation: unknown): T {
  if (!isObject(english) || !isObject(translation)) {
    return (translation === undefined ? english : translation) as T;
  }
  const result: Record<string, unknown> = { ...english };
  for (const [key, value] of Object.entries(translation)) {
    if (key in english) result[key] = withFallback((english as Record<string, unknown>)[key], value);
  }
  return result as T;
}
