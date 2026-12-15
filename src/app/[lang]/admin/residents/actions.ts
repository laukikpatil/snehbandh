"use server";

import { redirect } from "next/navigation";
import { getDictionary } from "@/i18n/dictionaries";
import { isLocale } from "@/i18n/config";
import { todayInIndia } from "@/lib/dates";
import { readForm } from "@/lib/forms/runForm";
import { saveHealthNotes as storeHealthNotes } from "@/lib/residents/healthNotesData";
import { healthFields, parseHealthNotes } from "@/lib/residents/healthNotesForm";
import {
  removalReasons,
  removeResidentDetails,
  type RemovalReason,
  type RemoveResult,
} from "@/lib/residents/residentRights";
import { addContact, addResident, updateContact, updateResident, type SaveResult } from "@/lib/residents/residentData";
import {
  contactFields,
  newResidentFields,
  parseContact,
  parseNewResident,
  parseResidentDetails,
  residentFields,
} from "@/lib/residents/residentForm";
import { canManageStaff, canSeeHealthNotes } from "@/lib/staff/roles";
import { requireStaff } from "@/lib/staff/requireStaff";

export type RecordFormState = {
  status: "idle" | "invalid" | "problem";
  errors: Partial<Record<string, string>>;
  values: Record<string, string>;
  attempt: number;
  result?: Exclude<SaveResult, "saved">;
};

type Problem = Exclude<SaveResult, "saved">;
const problem = (values: Record<string, string>, attempt: number, result: Problem): RecordFormState => ({
  status: "problem",
  errors: {},
  values,
  attempt,
  result,
});

/** Records a new resident from a booking, with the consent wording they agreed to. */
export async function saveNewResident(
  lang: string,
  bookingId: string,
  previous: RecordFormState,
  formData: FormData,
): Promise<RecordFormState> {
  await requireStaff(lang);
  const values = readForm(formData, newResidentFields);
  const attempt = previous.attempt + 1;
  const parsed = parseNewResident(values, todayInIndia(new Date()));
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values, attempt };
  // The wording is taken from the server's own text, never from the form.
  const consentText = (await getDictionary(isLocale(lang) ? lang : "en")).admin.residents.consentText;
  const saved = await addResident(bookingId, parsed.value, consentText);
  if (saved.result !== "saved" || !saved.id) return problem(values, attempt, saved.result === "saved" ? "failed" : saved.result);
  redirect(`/${lang}/admin/residents/${saved.id}`);
}

export async function saveResidentDetails(
  lang: string,
  id: string,
  previous: RecordFormState,
  formData: FormData,
): Promise<RecordFormState> {
  await requireStaff(lang);
  const values = readForm(formData, residentFields);
  const attempt = previous.attempt + 1;
  const parsed = parseResidentDetails(values);
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values, attempt };
  const result = await updateResident(id, parsed.value);
  if (result !== "saved") return problem(values, attempt, result);
  redirect(`/${lang}/admin/residents/${id}?saved=1`);
}

/** Adds a contact (contactId null) or changes one. */
export async function saveContact(
  lang: string,
  residentId: string,
  contactId: string | null,
  previous: RecordFormState,
  formData: FormData,
): Promise<RecordFormState> {
  await requireStaff(lang);
  const values = readForm(formData, contactFields);
  const attempt = previous.attempt + 1;
  const parsed = parseContact(values);
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values, attempt };
  const result = contactId ? await updateContact(contactId, parsed.value) : await addContact(residentId, parsed.value);
  if (result !== "saved") return problem(values, attempt, result);
  redirect(`/${lang}/admin/residents/${residentId}?saved=1`);
}

export type RemoveState = { attempt: number; result?: Problem };

export async function removeContact(
  lang: string,
  residentId: string,
  contactId: string,
  previous: RemoveState,
): Promise<RemoveState> {
  await requireStaff(lang);
  const result = await updateContact(contactId, { active: false });
  if (result !== "saved") return { attempt: previous.attempt + 1, result };
  redirect(`/${lang}/admin/residents/${residentId}?saved=1`);
}

/** Saves a resident's health notes. Only care staff and super admins; the database checks again. */
export async function saveHealthNotes(
  lang: string,
  residentId: string,
  previous: RecordFormState,
  formData: FormData,
): Promise<RecordFormState> {
  const me = await requireStaff(lang);
  const values = readForm(formData, healthFields);
  const attempt = previous.attempt + 1;
  if (!canSeeHealthNotes(me)) return problem(values, attempt, "notAllowed");
  const parsed = parseHealthNotes(values);
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values, attempt };
  const result = await storeHealthNotes(residentId, parsed.value);
  if (result !== "saved") return problem(values, attempt, result);
  redirect(`/${lang}/admin/residents/${residentId}?saved=1`);
}

export type RemoveDetailsState = {
  attempt: number;
  errors: { reason?: string; consent?: string };
  reason: string;
  result?: Exclude<RemoveResult, "removed">;
};

/** Removes a resident's personal details. Super admins only; the database checks again. */
export async function removeDetails(
  lang: string,
  residentId: string,
  previous: RemoveDetailsState,
  formData: FormData,
): Promise<RemoveDetailsState> {
  const me = await requireStaff(lang);
  const reason = String(formData.get("reason") ?? "");
  const attempt = previous.attempt + 1;
  if (!canManageStaff(me.role)) return { attempt, errors: {}, reason, result: "notAllowed" };
  const errors: RemoveDetailsState["errors"] = {};
  if (!(removalReasons as readonly string[]).includes(reason)) errors.reason = "choose";
  if (formData.get("consent") !== "yes") errors.consent = "confirmNeeded";
  if (errors.reason || errors.consent) return { attempt, errors, reason };
  const result = await removeResidentDetails(residentId, reason as RemovalReason);
  if (result !== "removed") return { attempt, errors: {}, reason, result };
  redirect(`/${lang}/admin/residents/${residentId}`);
}
