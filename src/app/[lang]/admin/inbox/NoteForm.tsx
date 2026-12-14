"use client";

import { useActionState } from "react";
import { PendingButton } from "@/components/admin/PendingButton";
import { TextField } from "@/components/forms/TextField";
import type { Dictionary } from "@/i18n/dictionaries";
import type { InboxKind } from "@/lib/inbox/statuses";
import { addInboxNote, type InboxActionState } from "./actions";

export function NoteForm({ lang, kind, id, dict }: { lang: string; kind: InboxKind; id: string; dict: Dictionary["admin"] }) {
  const [state, action] = useActionState<InboxActionState, FormData>(addInboxNote.bind(null, lang, kind, id), {
    attempt: 0,
  });
  const text = dict.inbox;
  const errors: Record<string, string> = dict.errors;
  return (
    <form key={state.attempt} action={action} noValidate className="mt-4 space-y-3">
      {state.saved ? (
        <p role="status" className="rounded-xl border-2 border-leaf bg-white p-3 font-semibold">
          {text.noteSaved}
        </p>
      ) : null}
      {state.result ? (
        <p role="alert" className="rounded-xl border-4 border-saffron bg-white p-3 font-semibold">
          {text.results[state.result]}
        </p>
      ) : null}
      <TextField
        name="body"
        label={text.addNote}
        hint={text.noteHint}
        multiline
        defaultValue={state.value}
        error={state.error ? (errors[state.error] ?? dict.errors.required) : undefined}
      />
      <PendingButton label={text.saveNote} pendingLabel={text.saving} />
    </form>
  );
}
