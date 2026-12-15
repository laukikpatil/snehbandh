"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { swapLocale, type Locale } from "@/i18n/config";

type Props = { to: Locale; text: string };

/** A link to this same page in the other language, named in that language. */
export function LanguageSwitch({ to, text }: Props) {
  const pathname = usePathname();
  return (
    <Link
      href={swapLocale(pathname, to)}
      lang={to}
      hrefLang={to}
      className="flex min-h-12 items-center font-semibold underline underline-offset-4"
    >
      {text}
    </Link>
  );
}
