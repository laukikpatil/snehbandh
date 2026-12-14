"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { ChoiceGroup } from "@/components/forms/ChoiceGroup";
import { ErrorSummary } from "@/components/forms/ErrorSummary";
import { FieldMessages } from "@/components/forms/FieldMessages";
import { describedBy, fieldId, optionId } from "@/components/forms/fieldIds";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { TextField } from "@/components/forms/TextField";
import type { Dictionary } from "@/i18n/dictionaries";
import { uploadPhotoForm, type ContentFormState } from "./actions";

const LONGEST_SIDE = 1600;

/** Makes a phone photo smaller (at most 1600 pixels across) and turns it into a JPEG. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, LONGEST_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("toBlob"))), "image/jpeg", 0.85),
  );
}

type Props = {
  lang: string;
  dict: Dictionary["admin"];
  /** Choices of where the photo goes, or a single fixed place (e.g. one team member). */
  places: { value: string; label: string }[];
  fixedPlace?: string;
};

export function PhotoUploadForm({ lang, dict, places, fixedPlace }: Props) {
  const initial: ContentFormState = { status: "idle", errors: {}, values: { where: fixedPlace ?? "" }, attempt: 0 };
  const [state, formAction, pending] = useActionState(uploadPhotoForm.bind(null, lang), initial);
  const text = dict.website.photos;
  const errors: Record<string, string> = dict.errors;
  const error = (name: string) => {
    const code = state.errors[name];
    return code ? (errors[code] ?? dict.errors.required) : undefined;
  };
  const items = [
    { name: "photo", label: text.file, anchor: fieldId("photo") },
    { name: "altText", label: text.altText, anchor: fieldId("altText") },
    { name: "where", label: text.where, anchor: optionId("where", places[0]?.value ?? "") },
  ].flatMap((f) => (error(f.name) ? [{ anchor: f.anchor, label: f.label, message: error(f.name) ?? "" }] : []));

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const file = data.get("photo");
    if (file instanceof File && file.size > 0) {
      try {
        data.set("photo", await shrink(file), "photo.jpg");
      } catch {
        // The browser could not read it; the server explains that it is not a usable photo.
      }
    }
    startTransition(() => formAction(data));
  }

  return (
    <form key={state.attempt} onSubmit={send} noValidate className="mt-4 space-y-6">
      {state.status === "invalid" ? <ErrorSummary heading={dict.errorSummary} items={items} /> : null}
      {state.status === "problem" && state.result ? (
        <p role="alert" className="rounded-xl border-4 border-saffron bg-white p-4 font-semibold">
          {dict.website.results[state.result]}
        </p>
      ) : null}
      {state.status === "saved" ? (
        <p role="status" className="rounded-xl border-2 border-leaf bg-white p-4 font-semibold">
          {text.uploaded}
        </p>
      ) : null}
      <div>
        <label htmlFor={fieldId("photo")} className="block text-lg font-semibold">
          {text.file}
        </label>
        <FieldMessages name="photo" hint={text.fileHint} error={error("photo")} />
        <input
          id={fieldId("photo")}
          name="photo"
          type="file"
          accept="image/*"
          aria-invalid={error("photo") ? true : undefined}
          aria-describedby={describedBy("photo", text.fileHint, error("photo"))}
          className="mt-2 block min-h-12 w-full rounded-lg border-2 border-ink-soft bg-white p-2 text-lg file:mr-3 file:min-h-10 file:rounded file:border-0 file:bg-leaf file:px-4 file:font-semibold file:text-white"
        />
      </div>
      <TextField name="altText" label={text.altText} hint={text.altTextHint} autoComplete="off" defaultValue={state.values.altText} error={error("altText")} />
      {fixedPlace ? (
        <input type="hidden" name="where" value={fixedPlace} />
      ) : (
        <ChoiceGroup name="where" legend={text.where} options={places} defaultValue={state.values.where} error={error("where")} />
      )}
      <SubmitButton pending={pending} label={text.upload} pendingLabel={text.uploading} />
    </form>
  );
}
