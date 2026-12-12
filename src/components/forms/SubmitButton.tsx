/** The send button. While sending it says so and cannot be pressed twice. */
export function SubmitButton({
  pending,
  label,
  pendingLabel,
}: {
  pending: boolean;
  label: string;
  pendingLabel: string;
}) {
  return (
    <button
      type="submit"
      disabled={pending}
      aria-disabled={pending}
      className="inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-leaf px-8 text-lg font-semibold text-white hover:bg-leaf-dark disabled:bg-ink-soft sm:w-auto"
    >
      {pending ? pendingLabel : label}
    </button>
  );
}
