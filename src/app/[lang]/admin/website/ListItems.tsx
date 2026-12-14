import Link from "next/link";
import type { ReactNode } from "react";

const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

/** One row in a Website list: what it is, whether it is hidden, and a "Change" link. */
export function ListItem({
  title,
  detail,
  hidden,
  hiddenLabel,
  href,
  linkText,
  linkLabel,
  picture,
}: {
  title: string;
  detail?: string;
  hidden: boolean;
  hiddenLabel: string;
  href: string;
  linkText: string;
  linkLabel: string;
  picture?: ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center gap-4 rounded-xl border-2 border-sand bg-white p-4">
      {picture}
      <div className="min-w-48 flex-1">
        <p className="text-lg font-semibold break-words">
          {title}
          {hidden ? <span className="ml-2 rounded bg-sand px-2 text-base font-normal">{hiddenLabel}</span> : null}
        </p>
        {detail ? <p className="break-words text-ink-soft">{detail}</p> : null}
      </div>
      <Link href={href} aria-label={linkLabel} className={link}>
        {linkText}
      </Link>
    </li>
  );
}

/** "Saved" message shown after a form sends staff back to the list. */
export function SavedNotice({ show, text }: { show: boolean; text: string }) {
  return show ? (
    <p role="status" className="mt-4 rounded-xl border-2 border-leaf bg-white p-4 font-semibold">
      {text}
    </p>
  ) : null;
}
