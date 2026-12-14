import { z } from "zod";

// Checking the Questions, Team and Photo forms on the staff screens. Error
// messages are codes looked up in admin.errors. The database checks the
// same limits again.

const checkbox = z
  .string()
  .optional()
  .transform((value) => value === "yes");
const sortOrder = z
  .string()
  .trim()
  .refine((value) => value === "" || /^\d{1,3}$/.test(value), "orderInvalid")
  .transform((value) => (value === "" ? 0 : Number(value)));
const text = (min: number, max: number) =>
  z
    .string()
    .transform((value) => value.replace(/\r\n/g, "\n").trim())
    .refine((value) => value.length > 0, "required")
    .refine((value) => value.length >= min, min <= 2 ? "nameTooShort" : "textTooShort")
    .refine((value) => value.length <= max, "tooLong");

const faqSchema = z.object({ question: text(3, 200), answer: text(3, 2000), sortOrder, active: checkbox });
const teamSchema = z.object({ name: text(2, 100), role: text(2, 100), sortOrder, active: checkbox });
const photoSchema = z.object({ altText: text(3, 200), sortOrder, active: checkbox });
const newPhotoSchema = z.object({ altText: text(3, 200), where: z.string().min(1, "choose") });

export type FaqInput = z.output<typeof faqSchema>;
export type TeamInput = z.output<typeof teamSchema>;
export type PhotoInput = z.output<typeof photoSchema>;
/** Where a new photo goes: "home", "gallery", "room:<room type id>" or "team:<member id>". */
export type NewPhotoInput = { altText: string; place: "home" | "gallery" | "room" | "team"; roomTypeId: string | null; teamMemberId: string | null };

export const faqFields = ["question", "answer", "sortOrder", "active"] as const;
export const teamFields = ["name", "role", "sortOrder", "active"] as const;
export const photoFields = ["altText", "sortOrder", "active"] as const;
export const newPhotoFields = ["altText", "where"] as const;

type Errors = Partial<Record<string, string>>;
export type Parsed<T> = { ok: true; value: T } | { ok: false; errors: Errors };

function parseWith<T>(schema: z.ZodType<T, Record<string, string | undefined>>, input: Record<string, string | undefined>): Parsed<T> {
  const result = schema.safeParse(input);
  if (result.success) return { ok: true, value: result.data };
  const errors: Errors = {};
  for (const issue of result.error.issues) errors[String(issue.path[0])] ??= issue.message;
  return { ok: false, errors };
}

export const parseFaq = (input: Record<string, string | undefined>) => parseWith(faqSchema, input);
export const parseTeamMember = (input: Record<string, string | undefined>) => parseWith(teamSchema, input);
export const parsePhoto = (input: Record<string, string | undefined>) => parseWith(photoSchema, input);

const isId = (value: string) => z.uuid().safeParse(value).success;

export function parseNewPhoto(input: Record<string, string | undefined>): Parsed<NewPhotoInput> {
  const parsed = parseWith(newPhotoSchema, input);
  const where = (input.where ?? "").trim();
  const [place, id = ""] = where.split(":");
  const valid =
    (where === "home" || where === "gallery" || ((place === "room" || place === "team") && isId(id)));
  if (!parsed.ok || !valid) {
    return { ok: false, errors: { ...(parsed.ok ? {} : parsed.errors), ...(valid ? {} : { where: "choose" }) } };
  }
  return {
    ok: true,
    value: {
      altText: parsed.value.altText,
      place: place as NewPhotoInput["place"],
      roomTypeId: place === "room" ? id : null,
      teamMemberId: place === "team" ? id : null,
    },
  };
}

/** JPEG files start with these three bytes. */
export function looksLikeJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}
