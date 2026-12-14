"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { todayInIndia } from "@/lib/dates";
import { readForm } from "@/lib/forms/runForm";
import { parseCancelReason, parsePayment } from "@/lib/payments/paymentForm";
import { cancelReceipt, recordPayment, type PaymentResult } from "@/lib/payments/paymentData";
import { requireStaff } from "@/lib/staff/requireStaff";

export type PaymentFormState = {
  status: "idle" | "invalid" | "problem";
  errors: Partial<Record<string, string>>;
  values: Record<string, string>;
  attempt: number;
  result?: Exclude<PaymentResult, "saved">;
};

export async function savePayment(
  lang: string,
  bookingId: string,
  previous: PaymentFormState,
  formData: FormData,
): Promise<PaymentFormState> {
  await requireStaff(lang);
  const values = readForm(formData, ["amount", "method", "reference", "paidOn", "payerName", "covers"]);
  const attempt = previous.attempt + 1;
  const parsed = parsePayment(values, todayInIndia(new Date()));
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values, attempt };
  const saved = await recordPayment(bookingId, parsed.value);
  if (saved.result !== "saved" || !saved.id) {
    return { status: "problem", errors: {}, values, attempt, result: saved.result === "saved" ? "failed" : saved.result };
  }
  redirect(`/${lang}/admin/payments/${saved.id}`);
}

export type CancelState = {
  attempt: number;
  value?: string;
  error?: string;
  result?: Exclude<PaymentResult, "saved">;
};

export async function cancelPayment(
  lang: string,
  id: string,
  previous: CancelState,
  formData: FormData,
): Promise<CancelState> {
  await requireStaff(lang);
  const values = readForm(formData, ["reason"]);
  const attempt = previous.attempt + 1;
  const parsed = parseCancelReason(values);
  if (!parsed.ok) return { attempt, value: values.reason, error: parsed.errors.reason };
  const result = await cancelReceipt(id, parsed.value);
  if (result !== "saved") return { attempt, value: values.reason, result };
  refresh();
  return { attempt };
}
