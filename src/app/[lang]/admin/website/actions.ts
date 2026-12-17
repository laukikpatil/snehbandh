"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { getDictionary } from "@/i18n/dictionaries";
import { isLocale } from "@/i18n/config";
import {
  addFaqDrafts,
  addPhoto,
  listFaq,
  saveEvent,
  saveFaq,
  savePhoto,
  saveTeamMember,
  saveTexts,
  type ContentResult,
} from "@/lib/content/contentData";
import {
  eventFields,
  faqFields,
  looksLikeJpeg,
  newPhotoFields,
  parseEvent,
  parseFaq,
  parseNewPhoto,
  parsePhoto,
  parseTeamMember,
  photoFields,
  teamFields,
} from "@/lib/content/contentForms";
import { SITE_CONTENT_TAG } from "@/lib/content/publicContent";
import { parseTextGroup, textGroups, type TextGroup } from "@/lib/content/textFields";
import { readForm } from "@/lib/forms/runForm";
import { requireStaff } from "@/lib/staff/requireStaff";

export type ContentFormState = {
  status: "idle" | "invalid" | "problem" | "saved";
  errors: Partial<Record<string, string>>;
  values: Record<string, string>;
  attempt: number;
  result?: Exclude<ContentResult, "saved">;
};

type Saver = (values: Record<string, string>) => Promise<{ errors: Partial<Record<string, string>> } | ContentResult>;

/** Shared steps: check sign-in, read and check the form, save, refresh the public pages. */
async function run(
  lang: string,
  fields: readonly string[],
  previous: ContentFormState,
  formData: FormData,
  saver: Saver,
): Promise<ContentFormState> {
  await requireStaff(lang);
  const values = readForm(formData, fields);
  const attempt = previous.attempt + 1;
  const outcome = await saver(values);
  if (typeof outcome === "object") return { status: "invalid", errors: outcome.errors, values, attempt };
  // The public pages show the change straight away. Refreshed after a problem
  // too: a form with several fields may have saved some before it stopped.
  updateTag(SITE_CONTENT_TAG);
  if (outcome !== "saved") return { status: "problem", errors: {}, values, attempt, result: outcome };
  return { status: "saved", errors: {}, values, attempt };
}

export async function saveTextForm(lang: string, group: TextGroup, previous: ContentFormState, formData: FormData) {
  let tidied: Record<string, string> = {};
  const state = await run(lang, textGroups[group], previous, formData, async (values) => {
    const parsed = parseTextGroup(group, values);
    if (!parsed.ok) return { errors: parsed.errors };
    tidied = parsed.value;
    return saveTexts(group, parsed.value);
  });
  // Show the numbers as they were saved, e.g. with +91 added.
  return state.status === "saved" ? { ...state, values: tidied } : state;
}

export async function saveFaqForm(lang: string, id: string | null, previous: ContentFormState, formData: FormData) {
  const state = await run(lang, faqFields, previous, formData, async (values) => {
    const parsed = parseFaq(values);
    return parsed.ok ? saveFaq(id, parsed.value) : { errors: parsed.errors };
  });
  if (state.status === "saved") redirect(`/${lang}/admin/website/questions?saved=1`);
  return state;
}

export async function saveTeamForm(lang: string, id: string | null, previous: ContentFormState, formData: FormData) {
  const state = await run(lang, teamFields, previous, formData, async (values) => {
    const parsed = parseTeamMember(values);
    return parsed.ok ? saveTeamMember(id, parsed.value) : { errors: parsed.errors };
  });
  if (state.status === "saved") redirect(`/${lang}/admin/website/team?saved=1`);
  return state;
}

export async function saveEventForm(lang: string, id: string | null, previous: ContentFormState, formData: FormData) {
  const state = await run(lang, eventFields, previous, formData, async (values) => {
    const parsed = parseEvent(values);
    return parsed.ok ? saveEvent(id, parsed.value) : { errors: parsed.errors };
  });
  if (state.status === "saved") redirect(`/${lang}/admin/website/events?saved=1`);
  return state;
}

export async function savePhotoForm(lang: string, id: string, previous: ContentFormState, formData: FormData) {
  const state = await run(lang, photoFields, previous, formData, async (values) => {
    const parsed = parsePhoto(values);
    return parsed.ok ? savePhoto(id, parsed.value) : { errors: parsed.errors };
  });
  if (state.status === "saved") redirect(`/${lang}/admin/website/photos?saved=1`);
  return state;
}

/** Receives a photo already made smaller (JPEG) in the browser. */
export async function uploadPhotoForm(lang: string, previous: ContentFormState, formData: FormData) {
  const state = await run(lang, newPhotoFields, previous, formData, async (values) => {
    const parsed = parseNewPhoto(values);
    const file = formData.get("photo");
    const photoError =
      !(file instanceof Blob) || file.size === 0
        ? "photoMissing"
        : file.size > 3 * 1024 * 1024 || !looksLikeJpeg(new Uint8Array(await file.slice(0, 4).arrayBuffer()))
          ? "photoNotImage"
          : null;
    if (!parsed.ok || photoError) {
      return { errors: { ...(parsed.ok ? {} : parsed.errors), ...(photoError ? { photo: photoError } : {}) } };
    }
    return addPhoto(file as Blob, parsed.value);
  });
  // A new, empty form after a successful upload, keeping "where" for the next photo.
  return state.status === "saved" ? { ...state, values: { where: state.values.where ?? "" } } : state;
}

export type DraftsState = { attempt: number; result?: Exclude<ContentResult, "saved"> };

export async function startFaqFromDrafts(lang: string, previous: DraftsState): Promise<DraftsState> {
  await requireStaff(lang);
  if (!isLocale(lang)) return { attempt: previous.attempt + 1, result: "failed" };
  if ((await listFaq()).length > 0) redirect(`/${lang}/admin/website/questions`);
  const result = await addFaqDrafts((await getDictionary(lang)).faq.items);
  if (result !== "saved") return { attempt: previous.attempt + 1, result };
  updateTag(SITE_CONTENT_TAG);
  redirect(`/${lang}/admin/website/questions?saved=1`);
}
