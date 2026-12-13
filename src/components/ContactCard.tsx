import type { ReactNode } from "react";

/** One way of getting in touch (phone, WhatsApp, email, address). */
export function ContactCard({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <li className="rounded-xl border border-sand bg-white p-5">
      <h3 className="text-xl font-semibold text-leaf">{title}</h3>
      {hint ? <p className="text-ink-soft">{hint}</p> : null}
      <div className="mt-2">{children}</div>
    </li>
  );
}
