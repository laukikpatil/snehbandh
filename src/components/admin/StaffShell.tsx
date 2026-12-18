import Link from "next/link";
import type { ReactNode } from "react";
import { signOut } from "@/app/[lang]/admin/actions";
import type { Dictionary } from "@/i18n/dictionaries";
import { canManageStaff, canSeeAccounts, type StaffMember } from "@/lib/staff/roles";

type Props = {
  lang: string;
  dict: Dictionary["admin"];
  staff: StaffMember;
  current: "today" | "inbox" | "bookings" | "residents" | "calendar" | "payments" | "accounts" | "sendBill" | "rooms" | "website" | "staff" | "changes" | "reports" | "help";
  children: ReactNode;
};

/** Who is signed in, the staff menu, and the screen's content. */
export function StaffShell({ lang, dict, staff, current, children }: Props) {
  const items = [
    { key: "today", href: `/${lang}/admin`, label: dict.nav.today },
    { key: "inbox", href: `/${lang}/admin/inbox`, label: dict.nav.inbox },
    { key: "bookings", href: `/${lang}/admin/bookings`, label: dict.nav.bookings },
    { key: "residents", href: `/${lang}/admin/residents`, label: dict.nav.residents },
    { key: "calendar", href: `/${lang}/admin/calendar`, label: dict.nav.calendar },
    { key: "payments", href: `/${lang}/admin/payments`, label: dict.nav.payments },
    // Staff without accounts access send bill photos to the accounts inbox instead.
    canSeeAccounts(staff)
      ? { key: "accounts", href: `/${lang}/admin/accounts`, label: dict.nav.accounts }
      : { key: "sendBill", href: `/${lang}/admin/send-bill`, label: dict.nav.sendBill },
    { key: "rooms", href: `/${lang}/admin/rooms`, label: dict.nav.rooms },
    { key: "website", href: `/${lang}/admin/website`, label: dict.nav.website },
    ...(canManageStaff(staff.role)
      ? [
          { key: "staff", href: `/${lang}/admin/staff`, label: dict.nav.staff },
          { key: "changes", href: `/${lang}/admin/changes`, label: dict.nav.changes },
          { key: "reports", href: `/${lang}/admin/reports`, label: dict.nav.reports },
        ]
      : []),
    { key: "help", href: `/${lang}/admin/help`, label: dict.nav.help },
  ];
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-sand pb-4 print:hidden">
        <p className="text-ink-soft">
          {dict.nav.signedInAs.replace("{name}", staff.name)} · {dict.roles[staff.role]}
        </p>
        <form action={signOut.bind(null, lang)}>
          <button
            type="submit"
            className="inline-flex min-h-12 items-center rounded-lg border-2 border-leaf bg-white px-4 font-semibold text-leaf-dark hover:bg-sand"
          >
            {dict.nav.signOut}
          </button>
        </form>
      </div>
      <nav aria-label={dict.nav.label} className="mt-4 print:hidden">
        <ul className="flex flex-wrap gap-2">
          {items.map((item) => (
            <li key={item.key}>
              <Link
                href={item.href}
                aria-current={item.key === current ? "page" : undefined}
                className="inline-flex min-h-12 items-center rounded-lg px-4 text-lg font-semibold text-leaf-dark hover:bg-sand aria-[current=page]:bg-leaf aria-[current=page]:text-white"
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="mt-6">{children}</div>
    </>
  );
}
