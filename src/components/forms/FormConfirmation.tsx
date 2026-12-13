"use client";

import { useEffect, useRef } from "react";
import { Missing } from "@/components/Placeholder";
import { whatsappHref } from "@/lib/contactLinks";
import { CallLink } from "./CallLink";

export type ConfirmationText = {
  sentCall: string;
  sentWhatsapp: string;
  whatsappButton: string;
  phoneMissing: string;
  whatsappMissing: string;
};

type Props = {
  heading: string;
  body: string;
  text: ConfirmationText;
  phone: string | null;
  whatsapp: string | null;
  whatsappText?: string;
};

/** Shown in place of the form once it has been sent. The heading takes focus. */
export function FormConfirmation({ heading, body, text, phone, whatsapp, whatsappText }: Props) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);

  return (
    <section className="mt-8 max-w-2xl rounded-2xl border-4 border-leaf bg-white p-6 sm:p-8">
      <h2 ref={title} tabIndex={-1} className="text-2xl font-bold text-leaf-dark">
        <span aria-hidden="true">✓ </span>
        {heading}
      </h2>
      <p className="mt-3 text-lg">{body}</p>
      <p className="mt-6">{text.sentCall}</p>
      <CallLink phone={phone} missingText={text.phoneMissing} />
      {whatsappText ? (
        <>
          <p className="mt-6">{text.sentWhatsapp}</p>
          {whatsapp ? (
            <a
              href={whatsappHref(whatsapp, whatsappText)}
              className="mt-2 inline-flex min-h-12 items-center rounded-lg bg-leaf px-6 font-semibold text-white hover:bg-leaf-dark"
            >
              {text.whatsappButton}
            </a>
          ) : (
            <p className="mt-2">
              <Missing text={text.whatsappMissing} />
            </p>
          )}
        </>
      ) : null}
    </section>
  );
}
