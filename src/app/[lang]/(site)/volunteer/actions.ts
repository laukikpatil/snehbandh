"use server";

import { defaultLocale, isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import type { FormState } from "@/lib/forms/formState";
import { runForm } from "@/lib/forms/runForm";
import { submitVolunteer } from "@/lib/volunteers/submitVolunteer";

const fields = ["name", "phone", "email", "helpWith", "availability", "message", "consent"];

export async function sendVolunteerSignUp(lang: string, previous: FormState, formData: FormData): Promise<FormState> {
  const dict = await getDictionary(isLocale(lang) ? lang : defaultLocale);
  // Each ticked box arrives on its own; they are kept together, comma-separated.
  formData.set("helpWith", formData.getAll("helpWith").filter((v) => typeof v === "string").join(","));
  return runForm(previous, formData, fields, (values) =>
    submitVolunteer({ ...values, consent: values.consent === "yes" }, dict),
  );
}
