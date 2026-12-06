import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

export function SiteHeader({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  return (
    <header className="border-b-4 border-saffron bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
        {/* Text wordmark stands in for the logo until it is supplied. */}
        <Link
          href={`/${lang}`}
          className="flex min-h-12 items-center text-2xl font-bold tracking-wide text-leaf"
        >
          {dict.site.name}
        </Link>
        <nav aria-label={dict.nav.label}>
          <ul className="flex gap-2">
            <li>
              <Link
                href={`/${lang}`}
                className="flex min-h-12 items-center rounded-lg px-4 font-semibold text-ink underline-offset-4 hover:underline"
              >
                {dict.nav.home}
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
