import { z } from "zod";

// Checking a note before it is saved. Error codes are looked up in admin.errors.

const noteSchema = z.object({
  body: z.string().trim().min(1, "required").max(1000, "tooLong"),
});

export type ParsedNote = { ok: true; body: string } | { ok: false; error: string };

export function parseNote(input: Record<string, string>): ParsedNote {
  const result = noteSchema.safeParse(input);
  if (result.success) return { ok: true, body: result.data.body };
  return { ok: false, error: result.error.issues[0]?.message ?? "required" };
}

const reasonSchema = z.string().trim().max(300, "tooLong");

export type ParsedReason = { ok: true; reason: string | null } | { ok: false; error: string };

/** The optional reason for declining an enquiry. */
export function parseDeclineReason(value: string): ParsedReason {
  const result = reasonSchema.safeParse(value);
  if (!result.success) return { ok: false, error: result.error.issues[0]?.message ?? "tooLong" };
  return { ok: true, reason: result.data === "" ? null : result.data };
}
