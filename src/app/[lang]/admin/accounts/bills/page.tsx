import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listCategories } from "@/lib/accounts/accountsData";
import { billProgress } from "@/lib/accounts/billForms";
import { listBills, type Bill } from "@/lib/accounts/billsData";
import { addDays, plainDate, todayInIndia } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canSeeAccounts } from "@/lib/staff/roles";
import { AccountsScreen, linkClass } from "../AccountsScreen";

const button =
  "inline-flex min-h-12 items-center rounded-lg bg-leaf px-5 text-lg font-semibold text-white hover:bg-leaf-dark";

export default async function BillsPage({ params }: PageProps<"/[lang]/admin/accounts/bills">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <Bills lang={lang} dict={dict.admin} />
    </Suspense>
  );
}

async function Bills({ lang, dict }: { lang: string; dict: Dictionary["admin"] }) {
  const me = await requireStaff(lang);
  const text = dict.bills;
  if (!canSeeAccounts(me)) return <AccountsScreen lang={lang} dict={dict} me={me} heading={text.heading}>{null}</AccountsScreen>;
  const today = todayInIndia(new Date());
  const [bills, categories] = await Promise.all([listBills(addDays(today, -90)), listCategories()]);
  const withProgress = bills.map((b) => ({ bill: b, progress: billProgress(b.amount, b.bill_payments) }));
  const unpaid = withProgress
    .filter((b) => b.bill.status === "open" && b.progress.state !== "paid")
    .sort((a, b) => (a.bill.due_date ?? "9999").localeCompare(b.bill.due_date ?? "9999"));
  const done = withProgress.filter((b) => !unpaid.includes(b));

  const row = ({ bill, progress }: { bill: Bill; progress: ReturnType<typeof billProgress> }) => {
    const state = bill.status === "cancelled" ? "cancelled" : progress.state;
    const overdue = state !== "paid" && state !== "cancelled" && bill.due_date !== null && bill.due_date < today;
    return (
      <li key={bill.id} className="rounded-xl border-2 border-sand bg-white p-4">
        <p className="text-ink-soft">
          {text.row
            .replace("{date}", plainDate(bill.bill_date))
            .replace("{category}", categories.find((c) => c.id === bill.category_id)?.name ?? "")}
        </p>
        <p className="text-lg font-semibold">
          {bill.vendor} · {text.states[state]}
        </p>
        <p>{bill.description}</p>
        <p>
          {text.amounts
            .replace("{amount}", formatRupees(bill.amount))
            .replace("{paid}", formatRupees(progress.paid))
            .replace("{left}", formatRupees(state === "cancelled" ? 0 : progress.left))}
        </p>
        {progress.waiting > 0 ? <p>{text.waitingAmount.replace("{amount}", formatRupees(progress.waiting))}</p> : null}
        {bill.due_date && state !== "paid" && state !== "cancelled" ? (
          <p className={overdue ? "font-semibold" : undefined}>
            {(overdue ? text.overdue : text.due).replace("{date}", plainDate(bill.due_date))}
          </p>
        ) : null}
        <Link
          href={`/${lang}/admin/accounts/bills/${bill.id}`}
          aria-label={text.openLabel.replace("{vendor}", bill.vendor).replace("{amount}", formatRupees(bill.amount))}
          className={linkClass}
        >
          {text.open}
        </Link>
      </li>
    );
  };

  return (
    <AccountsScreen lang={lang} dict={dict} me={me} heading={text.heading}>
      <p className="mt-3 text-lg">{text.intro}</p>
      <p className="mt-4">
        <Link href={`/${lang}/admin/accounts/bills/new`} className={button}>
          {text.record}
        </Link>
      </p>
      <h2 className="mt-8 text-2xl font-bold text-leaf-dark">{text.unpaidHeading}</h2>
      {unpaid.length === 0 ? <p className="mt-3 text-lg">{text.noUnpaid}</p> : <ul className="mt-3 space-y-3">{unpaid.map(row)}</ul>}
      <h2 className="mt-8 text-2xl font-bold text-leaf-dark">{text.paidHeading}</h2>
      {done.length === 0 ? <p className="mt-3 text-lg">{text.noPaid}</p> : <ul className="mt-3 space-y-3">{done.map(row)}</ul>}
    </AccountsScreen>
  );
}
