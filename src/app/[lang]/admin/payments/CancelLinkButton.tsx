"use client";

import { useActionState } from "react";
import { cancelLink, type CancelLinkState } from "./linkActions";

type Props = {
  lang: string;
  id: string;
  label: string;
  cancellingLabel: string;
  results: Record<string, string>;
};

/** Cancels an unpaid payment link at Razorpay, so it can no longer be paid. */
export function CancelLinkButton({ lang, id, label, cancellingLabel, results }: Props) {
  const initial: CancelLinkState = { attempt: 0 };
  const [state, action, pending] = useActionState(cancelLink.bind(null, lang, id), initial);
  return (
    <form action={action}>
      {state.result ? (
        <p role="alert" className="mb-2 rounded-xl border-4 border-saffron bg-white p-3 font-semibold">
          {results[state.result]}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-12 items-center rounded-lg border-2 border-leaf bg-white px-4 font-semibold text-leaf-dark hover:bg-sand disabled:opacity-70"
      >
        {pending ? cancellingLabel : label}
      </button>
    </form>
  );
}
