"use client";

import { useActionState } from "react";
import { ChoiceGroup } from "@/components/forms/ChoiceGroup";
import { ErrorSummary } from "@/components/forms/ErrorSummary";
import { fieldId, optionId } from "@/components/forms/fieldIds";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { TextField } from "@/components/forms/TextField";
import type { Dictionary } from "@/i18n/dictionaries";
import { saveBooking, type BookingFormState } from "../actions";

type Props = {
  lang: string;
  dict: Dictionary["admin"];
  dates: { stayLength: string; arrival: string; departure: string };
  enquiryId: string;
  start: { guestName: string; guestPhone: string };
  beds: { value: string; label: string }[];
};

/** Step 2 of a booking: a free bed and who the guest is. */
export function GuestForm({ lang, dict, dates, enquiryId, start, beds }: Props) {
  const initial: BookingFormState = { status: "idle", errors: {}, values: { ...dates, ...start }, attempt: 0 };
  const [state, action, pending] = useActionState(saveBooking.bind(null, lang), initial);
  const text = dict.bookings;
  const errors: Record<string, string> = dict.errors;
  const error = (name: string) => {
    const code = state.errors[name];
    return code ? (errors[code] ?? dict.errors.required) : undefined;
  };
  const fields = [
    { name: "bedId", label: text.bed, anchor: optionId("bedId", beds[0]?.value ?? "") },
    { name: "guestName", label: text.guestName, anchor: fieldId("guestName") },
    { name: "guestPhone", label: text.guestPhone, anchor: fieldId("guestPhone") },
    { name: "departure", label: text.departure, anchor: fieldId("guestName") },
  ];
  const items = fields.flatMap((f) => {
    const message = error(f.name);
    return message ? [{ anchor: f.anchor, label: f.label, message }] : [];
  });
  const v = state.values;

  return (
    <form key={state.attempt} action={action} noValidate className="mt-4 space-y-6">
      {state.status === "invalid" ? <ErrorSummary heading={dict.errorSummary} items={items} /> : null}
      {state.status === "problem" && state.result ? (
        <p role="alert" className="rounded-xl border-4 border-saffron bg-white p-4 font-semibold">
          {text.results[state.result]}
        </p>
      ) : null}
      <input type="hidden" name="stayLength" value={dates.stayLength} />
      <input type="hidden" name="arrival" value={dates.arrival} />
      <input type="hidden" name="departure" value={dates.departure} />
      <input type="hidden" name="enquiry" value={enquiryId} />
      <ChoiceGroup name="bedId" legend={text.bed} options={beds} defaultValue={v.bedId} error={error("bedId")} />
      <TextField name="guestName" label={text.guestName} autoComplete="off" defaultValue={v.guestName} error={error("guestName")} />
      <TextField
        name="guestPhone"
        label={text.guestPhone}
        type="tel"
        inputMode="tel"
        autoComplete="off"
        defaultValue={v.guestPhone}
        error={error("guestPhone")}
      />
      <SubmitButton pending={pending} label={text.save} pendingLabel={text.saving} />
    </form>
  );
}
