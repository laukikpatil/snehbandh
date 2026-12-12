"use client";

import { useActionState } from "react";
import { ChoiceGroup, type Choice } from "@/components/forms/ChoiceGroup";
import { ConsentBox } from "@/components/forms/ConsentBox";
import { ErrorSummary } from "@/components/forms/ErrorSummary";
import { fieldId, optionId } from "@/components/forms/fieldIds";
import { FormConfirmation } from "@/components/forms/FormConfirmation";
import { errorText, summaryItems, type FormsText } from "@/components/forms/formText";
import { Honeypot } from "@/components/forms/Honeypot";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { TextField } from "@/components/forms/TextField";
import type { Dictionary } from "@/i18n/dictionaries";
import { initialFormState } from "@/lib/forms/formState";
import { sendVisitRequest } from "./actions";

type Props = {
  lang: string;
  text: Dictionary["visit"];
  forms: FormsText;
  times: Choice[];
  maxVisitors: number;
  phone: string | null;
  whatsapp: string | null;
};

export function VisitForm({ lang, text, forms, times, maxVisitors, phone, whatsapp }: Props) {
  const [state, action, pending] = useActionState(
    sendVisitRequest.bind(null, lang),
    initialFormState,
  );

  if (state.status === "sent") {
    return (
      <FormConfirmation
        heading={text.sentHeading}
        body={text.sentBody}
        text={forms}
        phone={phone}
        whatsapp={whatsapp}
        whatsappText={state.whatsappText}
      />
    );
  }

  const v = state.values;
  const error = (name: string) => errorText(state.errors[name], forms);
  const items = summaryItems(
    state,
    [
      { name: "name", label: text.name, anchor: fieldId("name") },
      { name: "phone", label: text.phone, anchor: fieldId("phone") },
      { name: "visitDate", label: text.date, anchor: fieldId("visitDate") },
      { name: "timeOfDay", label: text.timeOfDay, anchor: optionId("timeOfDay", times[0].value) },
      { name: "visitors", label: text.visitors, anchor: fieldId("visitors") },
      { name: "consent", label: forms.consentShort, anchor: fieldId("consent") },
    ],
    forms,
  );

  // The form is redrawn after each attempt (key) so it shows what the visitor typed.
  return (
    <form key={state.attempt} action={action} noValidate className="relative mt-8 max-w-2xl space-y-8">
      {state.status === "invalid" || state.status === "failed" ? (
        <ErrorSummary
          heading={forms.errorSummary}
          items={items}
          failed={
            state.status === "failed"
              ? { message: forms.failed, callText: forms.failedCall, phone, phoneMissing: forms.phoneMissing }
              : undefined
          }
        />
      ) : null}
      <TextField name="name" label={text.name} autoComplete="name" defaultValue={v.name} error={error("name")} />
      <TextField
        name="phone"
        label={text.phone}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        hint={forms.phoneHint}
        defaultValue={v.phone}
        error={error("phone")}
      />
      <TextField
        name="visitDate"
        label={text.date}
        type="date"
        hint={text.dateHint}
        defaultValue={v.visitDate}
        error={error("visitDate")}
      />
      <ChoiceGroup name="timeOfDay" legend={text.timeOfDay} options={times} defaultValue={v.timeOfDay} error={error("timeOfDay")} />
      <TextField
        name="visitors"
        label={text.visitors}
        type="number"
        inputMode="numeric"
        min="1"
        max={String(maxVisitors)}
        hint={text.visitorsHint}
        defaultValue={v.visitors ?? "1"}
        error={error("visitors")}
      />
      <ConsentBox label={text.consent} error={error("consent")} defaultChecked={v.consent === "yes"} />
      <Honeypot label={forms.honeypot} />
      <SubmitButton pending={pending} label={text.submit} pendingLabel={forms.sending} />
    </form>
  );
}
