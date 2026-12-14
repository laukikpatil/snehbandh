"use client";

import { useActionState } from "react";
import { CheckboxField } from "@/components/forms/CheckboxField";
import { ChoiceGroup } from "@/components/forms/ChoiceGroup";
import { fieldId, optionId } from "@/components/forms/fieldIds";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { TextField } from "@/components/forms/TextField";
import type { Dictionary } from "@/i18n/dictionaries";
import { saveRoomForm, type RoomFormState } from "./actions";
import { FormProblems, fieldError } from "./FormProblems";

type Props = {
  lang: string;
  dict: Dictionary["admin"];
  /** null when adding a new room. */
  id: string | null;
  start: Record<string, string>;
  types: { id: string; name: string }[];
};

const bedChoices = ["1", "2", "3", "4", "5", "6"];

export function RoomForm({ lang, dict, id, start, types }: Props) {
  const initial: RoomFormState = { status: "idle", errors: {}, values: start, attempt: 0 };
  const [state, action, pending] = useActionState(saveRoomForm.bind(null, lang, id), initial);
  const text = dict.rooms.roomForm;
  const error = (name: string) => fieldError(state, dict, name);
  const v = state.values;
  const fields = [
    { name: "label", label: text.label, anchor: fieldId("label") },
    { name: "roomTypeId", label: text.roomType, anchor: optionId("roomTypeId", types[0]?.id ?? "") },
    { name: "beds", label: text.beds, anchor: optionId("beds", "1") },
  ];

  return (
    <form key={state.attempt} action={action} noValidate className="mt-6 space-y-6">
      <FormProblems state={state} dict={dict} fields={fields} />
      <TextField name="label" label={text.label} hint={text.labelHint} autoComplete="off" defaultValue={v.label} error={error("label")} />
      <ChoiceGroup
        name="roomTypeId"
        legend={text.roomType}
        defaultValue={v.roomTypeId}
        error={error("roomTypeId")}
        options={types.map((type) => ({ value: type.id, label: type.name }))}
      />
      <ChoiceGroup
        name="beds"
        legend={text.beds}
        defaultValue={v.beds}
        error={error("beds")}
        options={bedChoices.map((count) => ({ value: count, label: count }))}
      />
      <p className="-mt-4 text-ink-soft">{text.bedsHint}</p>
      <CheckboxField name="active" label={text.active} hint={text.activeHint} defaultChecked={v.active === "yes"} />
      <SubmitButton pending={pending} label={text.save} pendingLabel={dict.rooms.saving} />
    </form>
  );
}
