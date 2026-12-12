// Shared by the website's forms, in the browser and on the server.

/** What the server decided about a submitted form. Errors are codes looked up in forms.errors. */
export type SubmitResult =
  | { status: "sent"; whatsappText?: string }
  | { status: "invalid"; errors: Partial<Record<string, string>> }
  | { status: "failed" };

/** What a form shows after each attempt. `values` lets the form keep what the visitor typed. */
export type FormState = {
  status: "idle" | SubmitResult["status"];
  errors: Partial<Record<string, string>>;
  values: Record<string, string>;
  attempt: number;
  /** Message typed in for the visitor if they tap "Send on WhatsApp" after sending. */
  whatsappText?: string;
};

export const initialFormState: FormState = { status: "idle", errors: {}, values: {}, attempt: 0 };

/** The hidden field that only automated spam programs fill in. */
export const HONEYPOT_FIELD = "website";
