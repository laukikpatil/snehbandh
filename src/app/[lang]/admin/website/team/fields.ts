import type { Dictionary } from "@/i18n/dictionaries";
import type { ContentField } from "../ContentForm";

export function teamFields(dict: Dictionary["admin"]): ContentField[] {
  const text = dict.website.team;
  return [
    { name: "name", label: text.name },
    { name: "role", label: text.role, hint: text.roleHint },
    { name: "sortOrder", label: text.sortOrder, hint: text.sortOrderHint, optional: true, kind: "number" },
    { name: "active", label: text.active, hint: text.activeHint, kind: "checkbox" },
  ];
}
