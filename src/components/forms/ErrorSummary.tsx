"use client";

import { useEffect, useRef } from "react";
import { CallLink } from "./CallLink";

export type SummaryItem = { anchor: string; label: string; message: string };

type Props = {
  heading: string;
  items: SummaryItem[];
  /** Shown instead of the list when sending failed. */
  failed?: { message: string; callText: string; phone: string | null; phoneMissing: string };
};

/**
 * A box at the top of the form listing what needs fixing, each linked to its
 * field. It takes focus when it appears, so screen readers announce it.
 */
export function ErrorSummary({ heading, items, failed }: Props) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus(), []);

  return (
    <div
      ref={box}
      tabIndex={-1}
      role="alert"
      className="rounded-xl border-4 border-saffron bg-white p-5"
    >
      {failed ? (
        <>
          <p className="font-bold">{failed.message}</p>
          <p className="mt-2">
            {failed.callText} <CallLink phone={failed.phone} missingText={failed.phoneMissing} />
          </p>
        </>
      ) : (
        <>
          <h2 className="text-xl font-bold">{heading}</h2>
          <ul className="mt-2">
            {items.map((item) => (
              <li key={item.anchor}>
                <a
                  href={`#${item.anchor}`}
                  className="inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4"
                >
                  {item.label}: {item.message}
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
