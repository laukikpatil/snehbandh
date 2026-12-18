import type { Dictionary } from "@/i18n/dictionaries";

/** The words every accounts form needs, from the staff dictionary. */
export function formText(dict: Dictionary["admin"], extra: { saved?: string; checkFirst?: string } = {}) {
  return {
    errorSummary: dict.errorSummary,
    errors: dict.errors as Record<string, string>,
    required: dict.errors.required,
    results: dict.accounts.results,
    optional: dict.accounts.form.optional,
    choose: dict.accounts.form.choose,
    ...extra,
  };
}

/** How an account is named in lists: "Cash box" or "SBI · ending 1234". */
export function accountLabel(dict: Dictionary["admin"], account: { name: string; last_digits: string | null }): string {
  return account.last_digits
    ? `${account.name} · ${dict.accounts.bankDigits.replace("{digits}", account.last_digits)}`
    : account.name;
}
