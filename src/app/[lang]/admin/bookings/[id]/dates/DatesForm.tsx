"use client";

import { useActionState } from "react";
import { ChoiceGroup } from "@/components/forms/ChoiceGroup";
import { ErrorSummary } from "@/components/forms/ErrorSummary";
import { fieldId, optionId } from "@/components/forms/fieldIds";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { TextField } from "@/components/forms/TextField";
import type { Dictionary } from "@/i18n/dictionaries";
import { saveNewDates, type BookingFormState } from "../../actions";

type Props = {
  lang: string;
  dict: Dictionary["admin"];
  id: string;
  /** A staying guest keeps their arrival day. */
  staying: boolean;
  arrivalText: string;
  start: { stayLength: string; arrival: string; departure: string };
};

export function DatesForm({ lang, dict, id, staying, arrivalText, start }: Props) {
  const initial: BookingFormState = { status: "idle", errors: {}, values: start, attempt: 0 };
  const [state, action, pending] = useActionState(saveNewDates.bind(null, lang, id), initial);
  const text = dict.bookings;
  const messages: Record<string, string> = dict.errors;
  const error = (name: string) => {
    const code = state.errors[name];
    return code ? (messages[code] ?? dict.errors.required) : undefined;
  };
  const items = [
    { name: "stayLength", label: text.stayLength, anchor: optionId("stayLength", "short") },
    { name: "arrival", label: text.arrival, anchor: fieldId("arrival") },
    { name: "departure", label: text.departure, anchor: fieldId("departure") },
  ].flatMap((f) => {
    const message = error(f.name);
    return message ? [{ anchor: f.anchor, label: f.label, message }] : [];
  });
  const problem =
    state.result === "taken" ? text.editDates.taken : state.result ? text.results[state.result] : null;
  const v = state.values;

  return (
    <form key={state.attempt} action={action} noValidate className="mt-6 space-y-6">
      {state.status === "invalid" ? <ErrorSummary heading={dict.errorSummary} items={items} /> : null}
      {state.status === "problem" && problem ? (
        <p role="alert" className="rounded-xl border-4 border-saffron bg-white p-4 font-semibold">
          {problem}
        </p>
      ) : null}
      <ChoiceGroup
        name="stayLength"
        legend={text.stayLength}
        defaultValue={v.stayLength}
        error={error("stayLength")}
        options={[
          { value: "short", label: text.stayLengths.short },
          { value: "long", label: text.stayLengths.long },
        ]}
      />
      {staying ? (
        <>
          <input type="hidden" name="arrival" value={start.arrival} />
          <p className="text-lg">{arrivalText}</p>
        </>
      ) : (
        <TextField name="arrival" label={text.arrival} type="date" defaultValue={v.arrival} error={error("arrival")} />
      )}
      <TextField
        name="departure"
        label={text.departure}
        type="date"
        hint={text.departureHint}
        optionalText={dict.rooms.optional}
        defaultValue={v.departure}
        error={error("departure")}
      />
      <SubmitButton pending={pending} label={text.editDates.save} pendingLabel={text.editDates.saving} />
    </form>
  );
}
