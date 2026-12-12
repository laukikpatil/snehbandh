// Element ids shared by fields, their hints and errors, and the error summary links.
export const fieldId = (name: string) => `field-${name}`;
export const optionId = (name: string, value: string) => `field-${name}-${value}`;
export const hintId = (name: string) => `field-${name}-hint`;
export const errorId = (name: string) => `field-${name}-error`;

/** ids for aria-describedby, skipping parts that are not shown. */
export function describedBy(name: string, hint?: string, error?: string): string | undefined {
  const ids = [hint ? hintId(name) : "", error ? errorId(name) : ""].filter(Boolean);
  return ids.length ? ids.join(" ") : undefined;
}
