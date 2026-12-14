"use client";

import { useActionState } from "react";
import { CheckboxField } from "@/components/forms/CheckboxField";
import { fieldId } from "@/components/forms/fieldIds";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { TextField } from "@/components/forms/TextField";
import type { Dictionary } from "@/i18n/dictionaries";
import { saveRoomTypeForm, type RoomFormState } from "./actions";
import { FormProblems, fieldError } from "./FormProblems";

type Props = {
  lang: string;
  dict: Dictionary["admin"];
  /** null when adding a new room type. */
  id: string | null;
  start: Record<string, string>;
};

export function RoomTypeForm({ lang, dict, id, start }: Props) {
  const initial: RoomFormState = { status: "idle", errors: {}, values: start, attempt: 0 };
  const [state, action, pending] = useActionState(saveRoomTypeForm.bind(null, lang, id), initial);
  const text = dict.rooms.typeForm;
  const optional = dict.rooms.optional;
  const error = (name: string) => fieldError(state, dict, name);
  const v = state.values;
  const fields = (["name", "description", "fromPerDay", "fromPerMonth", "sortOrder"] as const).map((name) => ({
    name,
    label: text[name],
    anchor: fieldId(name),
  }));

  return (
    <form key={state.attempt} action={action} noValidate className="mt-6 space-y-6">
      <FormProblems state={state} dict={dict} fields={fields} />
      <TextField name="name" label={text.name} hint={text.nameHint} autoComplete="off" defaultValue={v.name} error={error("name")} />
      <TextField
        name="description"
        label={text.description}
        hint={text.descriptionHint}
        optionalText={optional}
        multiline
        defaultValue={v.description}
        error={error("description")}
      />
      <TextField
        name="fromPerDay"
        label={text.fromPerDay}
        hint={text.priceHint}
        optionalText={optional}
        inputMode="numeric"
        autoComplete="off"
        defaultValue={v.fromPerDay}
        error={error("fromPerDay")}
      />
      <TextField
        name="fromPerMonth"
        label={text.fromPerMonth}
        hint={text.priceHint}
        optionalText={optional}
        inputMode="numeric"
        autoComplete="off"
        defaultValue={v.fromPerMonth}
        error={error("fromPerMonth")}
      />
      <TextField
        name="sortOrder"
        label={text.sortOrder}
        hint={text.sortOrderHint}
        optionalText={optional}
        inputMode="numeric"
        autoComplete="off"
        defaultValue={v.sortOrder}
        error={error("sortOrder")}
      />
      <CheckboxField name="active" label={text.active} hint={text.activeHint} defaultChecked={v.active === "yes"} />
      <SubmitButton pending={pending} label={text.save} pendingLabel={dict.rooms.saving} />
    </form>
  );
}
