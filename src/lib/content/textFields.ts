import { z } from "zod";
import { visitorPhone } from "@/lib/contactLinks";

// The pieces of website text staff can change, and the rules for each.
// Labels and hints live in admin.website in the dictionary. A blank field
// means "not given yet": the website then shows its placeholder.

export const textGroups = {
  contact: ["phone_main", "phone_other", "whatsapp", "email", "visiting_hours", "directions_road", "directions_rail"],
  pages: ["home_intro", "about_story", "about_mission"],
} as const;

export type TextGroup = keyof typeof textGroups;
export type TextKey = (typeof textGroups)[TextGroup][number];

type Kind = "phone" | "email" | "line" | "paragraphs";
export const textKinds: Record<TextKey, { kind: Kind; max: number }> = {
  phone_main: { kind: "phone", max: 30 },
  phone_other: { kind: "phone", max: 30 },
  whatsapp: { kind: "phone", max: 30 },
  email: { kind: "email", max: 100 },
  visiting_hours: { kind: "line", max: 200 },
  directions_road: { kind: "paragraphs", max: 1000 },
  directions_rail: { kind: "paragraphs", max: 1000 },
  home_intro: { kind: "paragraphs", max: 400 },
  about_story: { kind: "paragraphs", max: 3000 },
  about_mission: { kind: "paragraphs", max: 1500 },
};

/** "+91 98765 43210" for an Indian mobile, "+91 2312345678" for a landline; other numbers as "+" and digits. */
export function tidyPhone(value: string): string {
  const full = visitorPhone(value);
  const d = full.slice(1);
  if (d.length === 12 && /^91[6-9]/.test(d)) return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  if (d.startsWith("91") && d.length === 12) return `+91 ${d.slice(2)}`;
  return full;
}

const isPhone = (value: string) => /^\+?[\d\s\-()]+$/.test(value) && value.replace(/\D/g, "").length >= 10 && value.replace(/\D/g, "").length <= 15;

function fieldSchema(key: TextKey) {
  const { kind, max } = textKinds[key];
  const base = z
    .string()
    .transform((value) => value.replace(/\r\n/g, "\n").trim())
    .refine((value) => value.length <= max, "tooLong");
  if (kind === "phone") return base.refine((value) => value === "" || isPhone(value), "phoneInvalid").transform((v) => (v ? tidyPhone(v) : ""));
  if (kind === "email") return base.refine((value) => value === "" || z.email().safeParse(value).success, "emailInvalid");
  if (kind === "line") return base.transform((value) => value.replace(/\s+/g, " "));
  return base;
}

type Errors = Partial<Record<string, string>>;
export type Parsed<T> = { ok: true; value: T } | { ok: false; errors: Errors };

export function parseTextGroup(group: TextGroup, input: Record<string, string>): Parsed<Record<TextKey, string>> {
  const errors: Errors = {};
  const value: Partial<Record<TextKey, string>> = {};
  for (const key of textGroups[group]) {
    const result = fieldSchema(key).safeParse(input[key] ?? "");
    if (result.success) value[key] = result.data;
    else errors[key] = result.error.issues[0]?.message ?? "required";
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: value as Record<TextKey, string> };
}
