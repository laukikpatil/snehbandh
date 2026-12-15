import Link from "next/link";
import { isDraftLocale, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { telHref } from "@/lib/contactLinks";
import { siteContent } from "@/lib/content/publicContent";
import { LanguageSwitch } from "./LanguageSwitch";
import { getNavItems } from "./navItems";
import { SiteNav } from "./SiteNav";

export async function SiteHeader({
  lang,
  dict,
}: {
  lang: Locale;
  dict: Dictionary;
}) {
  const phone = (await siteContent()).phones[0];
  return (
    <header className="border-b-4 border-saffron bg-white">
      <div className="bg-leaf-dark text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 px-4">
          <p className="flex min-h-12 flex-wrap items-center gap-x-2">
            {dict.header.callUs}{" "}
            {phone ? (
              <a
                href={telHref(phone)}
                className="flex min-h-12 items-center font-semibold underline underline-offset-4"
              >
                {phone}
              </a>
            ) : (
              <span className="italic">{dict.placeholder.phone}</span>
            )}
          </p>
          <LanguageSwitch
            to={lang === "en" ? "mr" : "en"}
            text={dict.language.switchText}
          />
        </div>
      </div>
      {isDraftLocale(lang) ? (
        <p className="bg-sand">
          <span className="mx-auto block max-w-5xl px-4 py-2 font-semibold text-ink">
            {dict.language.draftNotice}
          </span>
        </p>
      ) : null}
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
        {/* Text wordmark stands in for the logo until it is supplied. */}
        <Link
          href={`/${lang}`}
          className="flex min-h-12 items-center text-2xl font-bold tracking-wide text-leaf"
        >
          {dict.site.name}
        </Link>
        <SiteNav
          items={getNavItems(lang, dict, { menuOnly: true })}
          label={dict.nav.label}
          menuLabel={dict.nav.menu}
        />
      </div>
    </header>
  );
}
