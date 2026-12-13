"use client";

import { useProblemText } from "@/components/admin/AdminText";

/** Shown when a staff screen cannot load, for example if the database is unreachable. */
export default function AdminError({ reset }: { error: Error; reset: () => void }) {
  const text = useProblemText();
  return (
    <div role="alert" className="rounded-xl border-4 border-saffron bg-white p-5">
      <h1 className="text-2xl font-bold text-leaf-dark">{text.heading}</h1>
      <p className="mt-2 text-lg">{text.body}</p>
      <button
        type="button"
        onClick={reset}
        className="mt-4 inline-flex min-h-12 items-center rounded-lg bg-leaf px-6 text-lg font-semibold text-white hover:bg-leaf-dark"
      >
        {text.retry}
      </button>
    </div>
  );
}
