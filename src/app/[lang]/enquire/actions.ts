"use server";

import { defaultLocale, isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { submitEnquiry } from "@/lib/enquiries/submitEnquiry";
import type { FormState } from "@/lib/forms/formState";
import { runForm } from "@/lib/forms/runForm";

const fields = [
  "name",
  "phone",
  "stayFor",
  "stayLength",
  "preferredDates",
  "roomType",
  "message",
  "consent",
];

export async function sendEnquiry(
  lang: string,
  previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const dict = await getDictionary(isLocale(lang) ? lang : defaultLocale);
  return runForm(previous, formData, fields, (values) =>
    submitEnquiry({ ...values, consent: values.consent === "yes" }, dict),
  );
}
