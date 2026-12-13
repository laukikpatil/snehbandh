"use client";

import { useFormStatus } from "react-dom";

/** A form's submit button that says it is working and cannot be pressed twice. */
export function PendingButton({
  label,
  pendingLabel,
  variant = "primary",
}: {
  label: string;
  pendingLabel: string;
  variant?: "primary" | "secondary";
}) {
  const { pending } = useFormStatus();
  const look =
    variant === "primary"
      ? "bg-leaf text-white hover:bg-leaf-dark disabled:bg-ink-soft"
      : "border-2 border-leaf bg-white text-leaf-dark hover:bg-sand disabled:text-ink-soft";
  return (
    <button
      type="submit"
      disabled={pending}
      aria-disabled={pending}
      className={`inline-flex min-h-12 items-center justify-center rounded-lg px-6 text-lg font-semibold ${look}`}
    >
      {pending ? pendingLabel : label}
    </button>
  );
}
