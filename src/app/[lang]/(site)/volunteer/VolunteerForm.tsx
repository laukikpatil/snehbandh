"use client";

import { useActionState } from "react";
import { CheckboxGroup } from "@/components/forms/CheckboxGroup";
import type { Choice } from "@/components/forms/ChoiceGroup";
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
import { sendVolunteerSignUp } from "./actions";

type Props = {
  lang: string;
  text: Dictionary["volunteer"];
  forms: FormsText;
  helpOptions: Choice[];
  phone: string | null;
  whatsapp: string | null;
};

export function VolunteerForm({ lang, text, forms, helpOptions, phone, whatsapp }: Props) {
  const [state, action, pending] = useActionState(sendVolunteerSignUp.bind(null, lang), initialFormState);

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
      { name: "email", label: text.email, anchor: fieldId("email") },
      { name: "helpWith", label: text.helpWith, anchor: optionId("helpWith", helpOptions[0].value) },
      { name: "availability", label: text.availability, anchor: fieldId("availability") },
      { name: "message", label: text.message, anchor: fieldId("message") },
      { name: "consent", label: forms.consentShort, anchor: fieldId("consent") },
    ],
    forms,
  );

  // The form is redrawn after each attempt (key) so it shows what the person typed.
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
        name="email"
        label={text.email}
        type="email"
        autoComplete="email"
        optionalText={forms.optional}
        defaultValue={v.email}
        error={error("email")}
      />
      <CheckboxGroup
        name="helpWith"
        legend={text.helpWith}
        hint={text.helpWithHint}
        options={helpOptions}
        checked={(v.helpWith ?? "").split(",")}
        error={error("helpWith")}
      />
      <TextField
        name="availability"
        label={text.availability}
        hint={text.availabilityHint}
        defaultValue={v.availability}
        error={error("availability")}
      />
      <TextField
        name="message"
        label={text.message}
        hint={text.messageHint}
        optionalText={forms.optional}
        multiline
        defaultValue={v.message}
        error={error("message")}
      />
      <ConsentBox label={text.consent} error={error("consent")} defaultChecked={v.consent === "yes"} />
      <Honeypot label={forms.honeypot} />
      <SubmitButton pending={pending} label={text.submit} pendingLabel={forms.sending} />
    </form>
  );
}
