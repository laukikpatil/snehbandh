"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getBooking } from "@/lib/bookings/bookingData";
import { readForm } from "@/lib/forms/runForm";
import { formatRupees } from "@/lib/money";
import { parseLinkRequest } from "@/lib/payments/paymentLinkForm";
import { cancelPaymentLink, createPaymentLink, type LinkResult } from "@/lib/payments/paymentLinks";
import { razorpayEnabled } from "@/lib/payments/razorpay";
import { getDictionary } from "@/i18n/dictionaries";
import { isLocale } from "@/i18n/config";
import { requireStaff } from "@/lib/staff/requireStaff";

export type LinkFormState = {
  status: "idle" | "invalid" | "problem";
  errors: Partial<Record<string, string>>;
  values: Record<string, string>;
  attempt: number;
  result?: Exclude<LinkResult, "saved">;
};

export async function makePaymentLink(
  lang: string,
  bookingId: string,
  previous: LinkFormState,
  formData: FormData,
): Promise<LinkFormState> {
  await requireStaff(lang);
  const values = readForm(formData, ["amount", "covers"]);
  const attempt = previous.attempt + 1;
  const parsed = parseLinkRequest(values);
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values, attempt };
  const booking = await getBooking(bookingId);
  if (!booking || !razorpayEnabled() || !isLocale(lang)) {
    return { status: "problem", errors: {}, values, attempt, result: "notAllowed" };
  }
  const text = (await getDictionary(lang)).admin.paymentLinks;
  const covers = parsed.value.covers ?? text.yourStay;
  const description = `${text.description.replace("{covers}", covers)} (${formatRupees(parsed.value.amount)})`;
  const result = await createPaymentLink(booking, parsed.value.amount, parsed.value.covers, description);
  if (result !== "saved") return { status: "problem", errors: {}, values, attempt, result };
  redirect(`/${lang}/admin/bookings/${bookingId}#links-heading`);
}

export type CancelLinkState = { attempt: number; result?: Exclude<LinkResult, "saved"> };

export async function cancelLink(lang: string, id: string, previous: CancelLinkState): Promise<CancelLinkState> {
  await requireStaff(lang);
  const result = await cancelPaymentLink(id);
  if (result !== "saved") return { attempt: previous.attempt + 1, result };
  refresh();
  return { attempt: previous.attempt + 1 };
}
