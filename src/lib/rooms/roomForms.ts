import { z } from "zod";

// Checking the room type and room forms on the staff screens. Error messages
// are codes looked up in admin.errors. The database checks the same limits.

const rupees = (max: number) =>
  z
    .string()
    .trim()
    .transform((value) => value.replace(/[,\s₹]/g, ""))
    .refine((value) => value === "" || /^\d+$/.test(value), "priceInvalid")
    .transform((value) => (value === "" ? null : Number(value)))
    .refine((value) => value === null || value <= max, "priceInvalid");

const checkbox = z
  .string()
  .optional()
  .transform((value) => value === "yes");

const roomTypeSchema = z.object({
  name: z.string().trim().min(1, "required").min(2, "nameTooShort").max(60, "tooLong"),
  description: z.string().trim().max(500, "tooLong"),
  fromPerDay: rupees(1_000_000),
  fromPerMonth: rupees(10_000_000),
  sortOrder: z
    .string()
    .trim()
    .refine((value) => value === "" || /^\d{1,3}$/.test(value), "orderInvalid")
    .transform((value) => (value === "" ? 0 : Number(value))),
  active: checkbox,
});

const roomSchema = z.object({
  label: z.string().trim().min(1, "required").max(20, "tooLong"),
  roomTypeId: z.uuid("choose"),
  beds: z
    .string()
    .trim()
    .refine((value) => /^[1-6]$/.test(value), "bedsInvalid")
    .transform(Number),
  active: checkbox,
});

export type RoomTypeInput = z.output<typeof roomTypeSchema>;
export type RoomInput = z.output<typeof roomSchema>;

export type Parsed<T> = { ok: true; value: T } | { ok: false; errors: Partial<Record<keyof T, string>> };

function parseWith<T extends Record<string, unknown>>(
  schema: z.ZodType<T, Record<string, string | undefined>>,
  input: Record<string, string | undefined>,
): Parsed<T> {
  const result = schema.safeParse(input);
  if (result.success) return { ok: true, value: result.data };
  const errors: Partial<Record<keyof T, string>> = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0] as keyof T;
    errors[field] ??= issue.message;
  }
  return { ok: false, errors };
}

export const roomTypeFields = ["name", "description", "fromPerDay", "fromPerMonth", "sortOrder", "active"] as const;
export const roomFields = ["label", "roomTypeId", "beds", "active"] as const;

export function parseRoomType(input: Record<string, string | undefined>): Parsed<RoomTypeInput> {
  return parseWith(roomTypeSchema, input);
}

export function parseRoom(input: Record<string, string | undefined>): Parsed<RoomInput> {
  return parseWith(roomSchema, input);
}
