import Link from "next/link";
import { organisation } from "@/content/organisation";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { getNavItems } from "./navItems";

export function SiteFooter({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  const { footer, placeholder, registration } = dict;
  const numbers = [
    [registration.number, organisation.registrationNumber],
    [registration.eightyG, organisation.eightyG],
    [registration.twelveA, organisation.twelveA],
  ] as const;

  return (
    <footer className="mt-auto bg-leaf-dark text-white">
      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-8 md:grid-cols-3">
        <div>
          <h2 className="text-xl font-bold">{footer.addressHeading}</h2>
          <address className="mt-2 not-italic">
          <p className="font-semibold">{dict.site.name}</p>
          {dict.address.lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
          </address>
        </div>
        <nav aria-label={footer.linksLabel}>
          <h2 className="text-xl font-bold">{footer.linksHeading}</h2>
          <ul className="mt-1">
            {getNavItems(lang, dict).map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="flex min-h-12 items-center underline underline-offset-4"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div>
          <h2 className="text-xl font-bold">{footer.registrationHeading}</h2>
          <p className="mt-2">{footer.registered}</p>
          <ul className="mt-2">
            {numbers.map(([label, value]) => (
              <li key={label}>
                {label}:{" "}
                {value ?? <span className="italic">{placeholder.toBeAdded}</span>}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 border-t border-white/30 px-4 py-2">
        <p className="py-2">
          © {dict.site.name}. {footer.rights}
        </p>
        {/* Staff screens are in English only, whatever the page language. */}
        <Link
          href="/en/admin"
          className="flex min-h-12 items-center underline underline-offset-4"
        >
          {footer.staffSignIn}
        </Link>
      </div>
    </footer>
  );
}
