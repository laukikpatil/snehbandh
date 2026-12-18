import type { Dictionary } from "@/i18n/dictionaries";
import { accountKinds } from "@/lib/accounts/accountForms";
import type { FormField } from "../AccountsForm";

/** The fields for adding an account, or changing one (whose kind stays as it is). */
export function accountFields(dict: Dictionary["admin"], editing: boolean): FormField[] {
  const text = dict.accounts.settings;
  return [
    { kind: "text", name: "name", label: text.name, hint: text.nameHint },
    editing
      ? { kind: "hidden", name: "kind" }
      : { kind: "choice", name: "kind", label: text.kind, options: accountKinds.map((k) => ({ value: k, label: dict.accounts.kinds[k] })) },
    { kind: "text", name: "lastDigits", label: text.lastDigits, hint: text.lastDigitsHint, optional: true, numeric: true },
    { kind: "text", name: "openingBalance", label: text.openingBalance, numeric: true },
    { kind: "text", name: "openingDate", label: text.openingDate, type: "date" },
  ];
}
