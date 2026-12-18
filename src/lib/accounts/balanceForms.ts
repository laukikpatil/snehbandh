import { z } from "zod";
import { choice, optionalText, parse, pastDate, rupees, type Parsed } from "./accountForms";

// Checking the balance forms: counting the cash, pairing a bank statement
// line by hand, and closing a month. Error codes are looked up in
// admin.errors. The database checks the same rules again.

const cashCountSchema = (today: string) =>
  z.object({
    date: pastDate(today),
    account: choice,
    counted: rupees(0, "moneyInvalid"),
    note: optionalText(300, 3),
  });
export type CashCount = z.output<ReturnType<typeof cashCountSchema>>;

/** `today` is the date in India (YYYY-MM-DD). */
export function parseCashCount(input: Record<string, string>, today: string): Parsed<CashCount> {
  return parse(cashCountSchema(today), input);
}

export const lineSources = ["entry", "stay_payment", "bill_payment", "salary", "advance"] as const;
export type LineSource = (typeof lineSources)[number];

/** A recorded line as a form value: "bill_payment:<id>". */
export const lineKey = (source: string, id: string) => `${source}:${id}`;

const pairSchema = z.object({
  line: z
    .string()
    .trim()
    .min(1, "choose")
    .transform((v) => v.split(":"))
    .refine(
      ([source, id, ...rest]) =>
        rest.length === 0 && (lineSources as readonly string[]).includes(source) && z.uuid().safeParse(id).success,
      "choose",
    )
    .transform(([source, id]) => ({ source: source as LineSource, id })),
});

export function parsePairing(input: Record<string, string>): Parsed<{ source: LineSource; id: string }> {
  const parsed = parse(pairSchema, input);
  return parsed.ok ? { ok: true, value: parsed.value.line } : parsed;
}

const closeSchema = z.object({ confirm: z.literal("yes", "confirmClose") });

export function parseClose(input: Record<string, string>): Parsed<true> {
  const parsed = parse(closeSchema, input);
  return parsed.ok ? { ok: true, value: true } : parsed;
}
