import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listAccounts, readBalances } from "@/lib/accounts/accountsData";
import { todayInIndia } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canManageStaff, canSeeAccounts } from "@/lib/staff/roles";
import { AccountsScreen, linkClass } from "./AccountsScreen";
import { accountLabel } from "./formText";

const button =
  "inline-flex min-h-12 items-center rounded-lg bg-leaf px-5 text-lg font-semibold text-white hover:bg-leaf-dark";
const secondButton =
  "inline-flex min-h-12 items-center rounded-lg border-2 border-leaf bg-white px-5 text-lg font-semibold text-leaf-dark hover:bg-sand";

export default async function AccountsPage({ params }: PageProps<"/[lang]/admin/accounts">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <Overview lang={lang} dict={dict.admin} />
    </Suspense>
  );
}

async function Overview({ lang, dict }: { lang: string; dict: Dictionary["admin"] }) {
  const me = await requireStaff(lang);
  const text = dict.accounts;
  if (!canSeeAccounts(me)) {
    return <AccountsScreen lang={lang} dict={dict} me={me} heading={text.heading} back={false}>{null}</AccountsScreen>;
  }
  const today = todayInIndia(new Date());
  const [accounts, balances] = await Promise.all([listAccounts(), readBalances(today)]);
  const shown = accounts.filter((a) => a.active || (balances.get(a.id) ?? 0) !== 0);

  return (
    <AccountsScreen lang={lang} dict={dict} me={me} heading={text.heading} back={false}>
      <p className="mt-3 text-lg">{text.intro}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Link href={`/${lang}/admin/accounts/money-in`} className={button}>
          {text.recordIncome}
        </Link>
        <Link href={`/${lang}/admin/accounts/transfer`} className={secondButton}>
          {text.recordTransfer}
        </Link>
      </div>

      <h2 className="mt-8 text-2xl font-bold text-leaf-dark">{text.balancesHeading}</h2>
      {shown.length === 0 ? (
        <p className="mt-3 text-lg">{text.noAccounts}</p>
      ) : (
        <ul className="mt-3 grid gap-3 md:grid-cols-2">
          {shown.map((a) => (
            <li key={a.id} className="rounded-xl border-2 border-sand bg-white p-4">
              <p className="text-ink-soft">
                {text.kinds[a.kind]}
                {a.active ? "" : ` · ${text.notInUse}`}
              </p>
              <p className="text-lg font-semibold">{accountLabel(dict, a)}</p>
              <p className="text-2xl font-bold">{formatRupees(balances.get(a.id) ?? 0)}</p>
              <Link
                href={`/${lang}/admin/accounts/book/${a.id}`}
                aria-label={text.openBookLabel.replace("{name}", a.name)}
                className={linkClass}
              >
                {text.openBook}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-ink-soft">{text.placeholderNote}</p>
      {canManageStaff(me.role) ? (
        <p className="mt-4">
          <Link href={`/${lang}/admin/accounts/settings`} className={linkClass}>
            {text.settingsLink}
          </Link>
        </p>
      ) : null}
    </AccountsScreen>
  );
}
