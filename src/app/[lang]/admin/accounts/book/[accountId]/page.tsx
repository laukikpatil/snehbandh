import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listAccounts, readCashBook } from "@/lib/accounts/accountsData";
import { addDays, shortDate, todayInIndia } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { addMonths, chosenMonth, monthChoices, monthName, monthOf } from "@/lib/reports/report";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canSeeAccounts } from "@/lib/staff/roles";
import { AccountsScreen, linkClass } from "../../AccountsScreen";
import { accountLabel } from "../../formText";

export default async function CashBookPage({ params, searchParams }: PageProps<"/[lang]/admin/accounts/book/[accountId]">) {
  const { lang, accountId } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <CashBook lang={lang} dict={dict.admin} accountId={accountId} searchParams={searchParams} />
    </Suspense>
  );
}

async function CashBook({
  lang,
  dict,
  accountId,
  searchParams,
}: {
  lang: string;
  dict: Dictionary["admin"];
  accountId: string;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await requireStaff(lang);
  const text = dict.accounts.book;
  if (!canSeeAccounts(me)) {
    return <AccountsScreen lang={lang} dict={dict} me={me} heading={dict.accounts.heading}>{null}</AccountsScreen>;
  }
  const account = (await listAccounts()).find((a) => a.id === accountId);
  if (!account) {
    return (
      <AccountsScreen lang={lang} dict={dict} me={me} heading={dict.accounts.heading}>
        <p className="mt-3 text-lg">{text.notFound}</p>
      </AccountsScreen>
    );
  }
  const today = todayInIndia(new Date());
  const thisMonth = monthOf(today);
  const asked = (await searchParams).month;
  const month = chosenMonth(typeof asked === "string" ? asked : undefined, thisMonth);
  const lastDay = month === thisMonth ? today : addDays(`${addMonths(month, 1)}-01`, -1);
  const book = await readCashBook(account.id, `${month}-01`, lastDay);
  const name = monthName(month);
  const opening = book?.opening ?? 0;
  const lines = book?.lines ?? [];
  const closing = lines.length ? lines[lines.length - 1].balance : opening;
  const label = accountLabel(dict, account);
  const link = (line: (typeof lines)[number]) => {
    switch (line.source) {
      case "stay_payment":
        return {
          what: text.stayPayment.replace("{number}", line.description ?? ""),
          href: `/${lang}/admin/payments/${line.source_id}`,
          openLabel: text.openReceiptLabel.replace("{number}", line.description ?? ""),
        };
      case "bill_payment":
        return {
          what: line.category ?? "",
          href: `/${lang}/admin/accounts/bills/${line.source_id}`,
          openLabel: text.openBillLabel.replace("{vendor}", line.party ?? ""),
        };
      case "salary":
        return {
          what: text.salaryLine.replace("{month}", monthName(line.description ?? month)),
          href: `/${lang}/admin/accounts/salaries/payslip/${line.source_id}`,
          openLabel: text.openSalaryLabel.replace("{name}", line.party ?? ""),
        };
      case "advance":
        return {
          what: text.advanceLine,
          href: `/${lang}/admin/accounts/salaries/employees/${line.source_id}`,
          openLabel: text.openEmployeeLabel.replace("{name}", line.party ?? ""),
        };
      default:
        return {
          what: line.category ?? (line.amount > 0 ? text.transferIn : text.transferOut),
          href: `/${lang}/admin/accounts/entries/${line.source_id}`,
          openLabel: text.openEntryLabel
            .replace("{date}", shortDate(line.line_date))
            .replace("{amount}", formatRupees(Math.abs(line.amount))),
        };
    }
  };
  const shown = lines.map((line, i) => ({
    ...line,
    ...link(line),
    key: `${line.source_id}-${i}`,
    // Lines whose details say nothing more than the label above them.
    plain: line.source === "stay_payment" || line.source === "salary",
  }));
  const Details = ({ line }: { line: (typeof shown)[number] }) => (
    <>
      <span className="block font-semibold">{line.what}</span>
      {line.party ? <span className="block">{line.party}</span> : null}
      {!line.plain && line.description ? <span className="block text-ink-soft">{line.description}</span> : null}
      <Link href={line.href} aria-label={line.openLabel} className={linkClass}>
        {text.open}
      </Link>
    </>
  );

  return (
    <AccountsScreen lang={lang} dict={dict} me={me} heading={text.heading.replace("{name}", label)}>
      <form method="get" className="mt-6 flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="block text-lg font-semibold">{text.month}</span>
          <select name="month" defaultValue={month} className="mt-1 min-h-12 rounded-lg border-2 border-ink-soft bg-white px-3 text-lg">
            {monthChoices(thisMonth).map((choice) => (
              <option key={choice} value={choice}>
                {monthName(choice)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="inline-flex min-h-12 items-center rounded-lg bg-leaf px-5 text-lg font-semibold text-white hover:bg-leaf-dark"
        >
          {text.show}
        </button>
      </form>

      <p className="mt-6 text-lg">{text.opening.replace("{month}", name).replace("{amount}", formatRupees(opening))}</p>
      {lines.length === 0 ? (
        <p className="mt-3 rounded-xl border-2 border-sand bg-white p-4">{text.empty.replace("{month}", name)}</p>
      ) : (
        <>
          {/* Phones: one card per line, so no amount is hidden off the side of the screen. */}
          <ul className="mt-3 space-y-3 md:hidden">
            {shown.map((line) => (
              <li key={line.key} className="rounded-xl border-2 border-sand bg-white p-4">
                <p className="text-ink-soft">{shortDate(line.line_date)}</p>
                <Details line={line} />
                <p className="mt-1 font-semibold">
                  {line.amount > 0
                    ? text.inLine.replace("{amount}", formatRupees(line.amount))
                    : text.outLine.replace("{amount}", formatRupees(-line.amount))}
                </p>
                <p>{text.balanceLine.replace("{amount}", formatRupees(line.balance))}</p>
              </li>
            ))}
          </ul>
          <table className="mt-3 hidden w-full border-collapse bg-white text-left md:table">
            <caption className="sr-only">{text.tableCaption.replace("{name}", label).replace("{month}", name)}</caption>
            <thead>
              <tr className="border-b-2 border-sand">
                <th scope="col" className="p-2">{text.date}</th>
                <th scope="col" className="p-2">{text.details}</th>
                <th scope="col" className="p-2 text-right">{text.moneyIn}</th>
                <th scope="col" className="p-2 text-right">{text.moneyOut}</th>
                <th scope="col" className="p-2 text-right">{text.balance}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((line) => (
                <tr key={line.key} className="border-b border-sand align-top">
                  <td className="p-2 whitespace-nowrap">{shortDate(line.line_date)}</td>
                  <td className="p-2">
                    <Details line={line} />
                  </td>
                  <td className="p-2 text-right whitespace-nowrap">{line.amount > 0 ? formatRupees(line.amount) : ""}</td>
                  <td className="p-2 text-right whitespace-nowrap">{line.amount < 0 ? formatRupees(-line.amount) : ""}</td>
                  <td className="p-2 text-right whitespace-nowrap font-semibold">{formatRupees(line.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <p className="mt-4 text-xl font-bold">{text.closing.replace("{month}", name).replace("{amount}", formatRupees(closing))}</p>
      {month === thisMonth ? <p className="text-ink-soft">{text.soFar}</p> : null}
    </AccountsScreen>
  );
}
