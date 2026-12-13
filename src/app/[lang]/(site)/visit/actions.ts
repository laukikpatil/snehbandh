"use server";

import { defaultLocale, isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import type { FormState } from "@/lib/forms/formState";
import { runForm } from "@/lib/forms/runForm";
import { submitVisit } from "@/lib/visits/submitVisit";

const fields = ["name", "phone", "visitDate", "timeOfDay", "visitors", "consent"];

export async function sendVisitRequest(
  lang: string,
  previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const dict = await getDictionary(isLocale(lang) ? lang : defaultLocale);
  return runForm(previous, formData, fields, (values) =>
    submitVisit({ ...values, consent: values.consent === "yes" }, dict),
  );
}
