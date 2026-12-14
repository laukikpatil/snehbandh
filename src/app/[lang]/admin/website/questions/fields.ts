import type { Dictionary } from "@/i18n/dictionaries";
import type { ContentField } from "../ContentForm";

export function questionFields(dict: Dictionary["admin"]): ContentField[] {
  const text = dict.website.questions;
  return [
    { name: "question", label: text.question },
    { name: "answer", label: text.answer, hint: text.answerHint, kind: "long" },
    { name: "sortOrder", label: text.sortOrder, hint: text.sortOrderHint, optional: true, kind: "number" },
    { name: "active", label: text.active, hint: text.activeHint, kind: "checkbox" },
  ];
}
