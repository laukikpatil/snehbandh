"use client";

import { useActionState } from "react";
import type { Choice } from "@/components/forms/ChoiceGroup";
import { ChoiceGroup } from "@/components/forms/ChoiceGroup";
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
import { sendEnquiry } from "./actions";

type Props = {
  lang: string;
  text: Dictionary["enquire"];
  forms: FormsText;
  consent: string;
  options: { stayFor: Choice[]; stayLength: Choice[]; roomType: Choice[] };
  phone: string | null;
  whatsapp: string | null;
};

export function EnquiryForm({ lang, text, forms, consent, options, phone, whatsapp }: Props) {
  const [state, action, pending] = useActionState(sendEnquiry.bind(null, lang), initialFormState);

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
  const first = (name: keyof typeof options) => optionId(name, options[name][0].value);
  const items = summaryItems(
    state,
    [
      { name: "name", label: text.name, anchor: fieldId("name") },
      { name: "phone", label: text.phone, anchor: fieldId("phone") },
      { name: "stayFor", label: text.stayFor, anchor: first("stayFor") },
      { name: "stayLength", label: text.stayLength, anchor: first("stayLength") },
      { name: "preferredDates", label: text.preferredDates, anchor: fieldId("preferredDates") },
      { name: "roomType", label: text.roomType, anchor: first("roomType") },
      { name: "message", label: text.message, anchor: fieldId("message") },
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
      <ChoiceGroup name="stayFor" legend={text.stayFor} options={options.stayFor} defaultValue={v.stayFor} error={error("stayFor")} />
      <ChoiceGroup
        name="stayLength"
        legend={text.stayLength}
        options={options.stayLength}
        defaultValue={v.stayLength}
        error={error("stayLength")}
      />
      <TextField
        name="preferredDates"
        label={text.preferredDates}
        hint={text.preferredDatesHint}
        optionalText={forms.optional}
        defaultValue={v.preferredDates}
        error={error("preferredDates")}
      />
      <ChoiceGroup
        name="roomType"
        legend={text.roomType}
        options={options.roomType}
        optionalText={forms.optional}
        defaultValue={v.roomType || "notSure"}
        error={error("roomType")}
      />
      <TextField
        name="message"
        label={text.message}
        multiline
        optionalText={forms.optional}
        defaultValue={v.message}
        error={error("message")}
      />
      <ConsentBox label={consent} error={error("consent")} defaultChecked={v.consent === "yes"} />
      <Honeypot label={forms.honeypot} />
      <SubmitButton pending={pending} label={text.submit} pendingLabel={forms.sending} />
    </form>
  );
}
