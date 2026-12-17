"use server";

import { refresh } from "next/cache";
import { readForm } from "@/lib/forms/runForm";
import { addNote, setEnquiryStatus, setVisitStatus, setVolunteerStatus, type SaveResult } from "@/lib/inbox/inboxData";
import { parseDeclineReason, parseNote } from "@/lib/inbox/noteForm";
import { isEnquiryStatus, isVisitStatus, isVolunteerStatus, type InboxKind } from "@/lib/inbox/statuses";
import { requireStaff } from "@/lib/staff/requireStaff";

export type InboxActionState = {
  attempt: number;
  result?: Exclude<SaveResult, "saved">;
  /** A problem with what was typed (an admin.errors code). */
  error?: string;
  saved?: boolean;
  value?: string;
};

export async function changeStatus(
  lang: string,
  kind: InboxKind,
  id: string,
  status: string,
  previous: InboxActionState,
  formData: FormData,
): Promise<InboxActionState> {
  await requireStaff(lang);
  const attempt = previous.attempt + 1;
  let result: SaveResult;
  if (kind === "enquiry" && isEnquiryStatus(status)) {
    const { reason: typed } = readForm(formData, ["reason"]);
    const reason = parseDeclineReason(typed);
    if (!reason.ok) return { attempt, error: reason.error, value: typed };
    result = await setEnquiryStatus(id, status, reason.reason);
  } else if (kind === "visit" && isVisitStatus(status)) {
    result = await setVisitStatus(id, status);
  } else if (kind === "volunteer" && isVolunteerStatus(status)) {
    result = await setVolunteerStatus(id, status);
  } else {
    result = "failed";
  }
  if (result !== "saved") return { attempt, result };
  refresh();
  return { attempt, saved: true };
}

export async function addInboxNote(
  lang: string,
  kind: InboxKind,
  id: string,
  previous: InboxActionState,
  formData: FormData,
): Promise<InboxActionState> {
  await requireStaff(lang);
  const attempt = previous.attempt + 1;
  const { body } = readForm(formData, ["body"]);
  const parsed = parseNote({ body });
  if (!parsed.ok) return { attempt, error: parsed.error, value: body };
  const result = await addNote(kind, id, parsed.body);
  if (result !== "saved") return { attempt, result, value: body };
  refresh();
  return { attempt, saved: true };
}
