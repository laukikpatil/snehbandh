"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { changeDates, checkOut, createBooking, setBookingStatus, type SaveResult } from "@/lib/bookings/bookingData";
import { parseGuest, parseStayDates } from "@/lib/bookings/bookingForm";
import { todayInIndia } from "@/lib/dates";
import { readForm } from "@/lib/forms/runForm";
import { requireStaff } from "@/lib/staff/requireStaff";

export type BookingFormState = {
  status: "idle" | "invalid" | "problem";
  errors: Partial<Record<string, string>>;
  values: Record<string, string>;
  attempt: number;
  result?: Exclude<SaveResult, "saved">;
};

export async function saveBooking(
  lang: string,
  previous: BookingFormState,
  formData: FormData,
): Promise<BookingFormState> {
  await requireStaff(lang);
  const values = readForm(formData, ["stayLength", "arrival", "departure", "enquiry", "bedId", "guestName", "guestPhone"]);
  const attempt = previous.attempt + 1;
  const dates = parseStayDates(values);
  const guest = parseGuest(values);
  if (!dates.ok || !guest.ok) {
    return { status: "invalid", errors: { ...(dates.ok ? {} : dates.errors), ...(guest.ok ? {} : guest.errors) }, values, attempt };
  }
  const saved = await createBooking(dates.value, guest.value, values.enquiry || null);
  if (saved.result !== "saved" || !saved.id) {
    return { status: "problem", errors: {}, values, attempt, result: saved.result === "saved" ? "failed" : saved.result };
  }
  redirect(`/${lang}/admin/bookings/${saved.id}`);
}

export type StageState = { attempt: number; result?: Exclude<SaveResult, "saved"> };

export async function changeBookingStage(
  lang: string,
  id: string,
  stage: "checked_in" | "cancelled" | "checked_out",
  previous: StageState,
): Promise<StageState> {
  await requireStaff(lang);
  const attempt = previous.attempt + 1;
  const result =
    stage === "checked_out" ? await checkOut(id, todayInIndia(new Date())) : await setBookingStatus(id, stage);
  if (result !== "saved") return { attempt, result };
  refresh();
  return { attempt };
}

export async function saveNewDates(
  lang: string,
  id: string,
  previous: BookingFormState,
  formData: FormData,
): Promise<BookingFormState> {
  await requireStaff(lang);
  const values = readForm(formData, ["stayLength", "arrival", "departure"]);
  const attempt = previous.attempt + 1;
  const dates = parseStayDates(values);
  if (!dates.ok) return { status: "invalid", errors: dates.errors, values, attempt };
  const result = await changeDates(id, dates.value);
  if (result !== "saved") return { status: "problem", errors: {}, values, attempt, result };
  redirect(`/${lang}/admin/bookings/${id}`);
}
