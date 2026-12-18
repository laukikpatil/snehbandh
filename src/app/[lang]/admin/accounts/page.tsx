import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listAccounts, readBalances } from "@/lib/accounts/accountsData";
import { getClosedUntil } from "@/lib/accounts/balancesData";
import { listSubmissions, listWaitingPayments } from "@/lib/accounts/billsData";
import { listWaitingStaffPayments } from "@/lib/accounts/salariesData";
import { monthName } from "@/lib/reports/report";
import { plainDate, todayInIndia } from "@/lib/dates";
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
  const [accounts, balances, waiting, inbox, staffWaiting, closedUntil] = await Promise.all([
    listAccounts(),
    readBalances(today),
    listWaitingPayments(),
    listSubmissions({ status: "new" }),
    listWaitingStaffPayments(),
    getClosedUntil(),
  ]);
  const nothingWaiting = waiting.length + staffWaiting.salaries.length + staffWaiting.advances.length === 0;
  const shown = accounts.filter((a) => a.active || (balances.get(a.id) ?? 0) !== 0);

  return (
    <AccountsScreen lang={lang} dict={dict} me={me} heading={text.heading} back={false}>
      <p className="mt-3 text-lg">{text.intro}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Link href={`/${lang}/admin/accounts/money-in`} className={button}>
          {text.recordIncome}
        </Link>
        <Link href={`/${lang}/admin/accounts/bills/new`} className={button}>
          {text.recordBill}
        </Link>
        <Link href={`/${lang}/admin/accounts/transfer`} className={secondButton}>
          {text.recordTransfer}
        </Link>
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-6">
        <li>
          <Link href={`/${lang}/admin/accounts/bills`} className={linkClass}>
            {text.billsLink}
          </Link>
        </li>
        <li>
          <Link href={`/${lang}/admin/accounts/salaries`} className={linkClass}>
            {text.salariesLink}
          </Link>
        </li>
        <li>
          <Link href={`/${lang}/admin/accounts/inbox`} className={linkClass}>
            {text.inboxLink}
            {inbox.length > 0 ? ` (${text.inboxCount.replace("{count}", String(inbox.length))})` : ""}
          </Link>
        </li>
      </ul>

      <h2 className="mt-8 text-2xl font-bold text-leaf-dark">{text.balancesLinksHeading}</h2>
      <ul className="mt-2 flex flex-wrap gap-x-6">
        {(
          [
            ["cash-count", text.cashCountLink],
            ["bank", text.bankLink],
            ["handover", text.handoverLink],
            ["close", text.closeLink],
          ] as const
        ).map(([path, label]) => (
          <li key={path}>
            <Link href={`/${lang}/admin/accounts/${path}`} className={linkClass}>
              {label}
            </Link>
          </li>
        ))}
      </ul>
      {closedUntil ? <p className="mt-2 text-lg">{text.closedUntil.replace("{date}", plainDate(closedUntil))}</p> : null}

      <h2 className="mt-8 text-2xl font-bold text-leaf-dark">{text.waitingHeading}</h2>
      {nothingWaiting ? (
        <p className="mt-3 text-lg">{text.waitingNone}</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {waiting.map((p) => (
            <li key={p.id} className="rounded-xl border-2 border-saffron bg-white p-4">
              <p className="text-lg">
                {text.waitingRow
                  .replace("{amount}", formatRupees(p.amount))
                  .replace("{vendor}", p.bills.vendor)
                  .replace("{date}", plainDate(p.paid_on))
                  .replace("{email}", p.created_by)}
              </p>
              <Link
                href={`/${lang}/admin/accounts/bills/${p.bill_id}#payment-${p.id}`}
                aria-label={text.openToDecideLabel.replace("{amount}", formatRupees(p.amount)).replace("{vendor}", p.bills.vendor)}
                className={linkClass}
              >
                {text.openToDecide}
              </Link>
            </li>
          ))}
          {staffWaiting.salaries.map((s) => (
            <li key={s.id} className="rounded-xl border-2 border-saffron bg-white p-4">
              <p className="text-lg">
                {text.waitingSalaryRow
                  .replace("{amount}", formatRupees(s.net))
                  .replace("{name}", s.employees.name)
                  .replace("{month}", monthName(s.month.slice(0, 7)))
                  .replace("{email}", s.created_by)}
              </p>
              <Link
                href={`/${lang}/admin/accounts/salaries/payslip/${s.id}`}
                aria-label={text.openSalaryLabel.replace("{amount}", formatRupees(s.net)).replace("{name}", s.employees.name)}
                className={linkClass}
              >
                {text.openToDecide}
              </Link>
            </li>
          ))}
          {staffWaiting.advances.map((a) => (
            <li key={a.id} className="rounded-xl border-2 border-saffron bg-white p-4">
              <p className="text-lg">
                {text.waitingAdvanceRow
                  .replace("{amount}", formatRupees(a.amount))
                  .replace("{name}", a.employees.name)
                  .replace("{date}", plainDate(a.given_on))
                  .replace("{email}", a.created_by)}
              </p>
              <Link
                href={`/${lang}/admin/accounts/salaries/employees/${a.employee_id}#advance-${a.id}`}
                aria-label={text.openSalaryLabel.replace("{amount}", formatRupees(a.amount)).replace("{name}", a.employees.name)}
                className={linkClass}
              >
                {text.openToDecide}
              </Link>
            </li>
          ))}
        </ul>
      )}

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
