"use client";

/** Opens the phone's or computer's print screen, where "Save as PDF" is one of the printers. */
export function PrintButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex min-h-12 items-center justify-center rounded-lg bg-leaf px-6 text-lg font-semibold text-white hover:bg-leaf-dark"
    >
      {label}
    </button>
  );
}
