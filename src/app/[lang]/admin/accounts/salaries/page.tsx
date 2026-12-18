import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listEmployees, listSalaries } from "@/lib/accounts/salariesData";
import { plainDate, todayInIndia } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { chosenMonth, monthChoices, monthName, monthOf } from "@/lib/reports/report";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canSeeAccounts } from "@/lib/staff/roles";
import { AccountsScreen, linkClass } from "../AccountsScreen";

const button =
  "inline-flex min-h-12 items-center rounded-lg bg-leaf px-5 text-lg font-semibold text-white hover:bg-leaf-dark";

export default async function SalariesPage({ params, searchParams }: PageProps<"/[lang]/admin/accounts/salaries">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <Salaries lang={lang} dict={dict.admin} asked={searchParams.then((s) => (typeof s.month === "string" ? s.month : undefined))} />
    </Suspense>
  );
}

async function Salaries({ lang, dict, asked }: { lang: string; dict: Dictionary["admin"]; asked: Promise<string | undefined> }) {
  const me = await requireStaff(lang);
  const text = dict.salaries;
  if (!canSeeAccounts(me)) return <AccountsScreen lang={lang} dict={dict} me={me} heading={text.heading}>{null}</AccountsScreen>;
  const thisMonth = monthOf(todayInIndia(new Date()));
  const month = chosenMonth(await asked, thisMonth);
  const name = monthName(month);
  const [employees, salaries] = await Promise.all([listEmployees(), listSalaries(`${month}-01`)]);
  const current = salaries.filter((s) => s.status === "paid" || s.status === "waiting_approval");
  const total = (status: string) => current.filter((s) => s.status === status).reduce((sum, s) => sum + s.net, 0);
  // Everyone working here, plus anyone who has left but was paid this month.
  const shown = employees.filter((e) => e.active || current.some((s) => s.employee_id === e.id));

  return (
    <AccountsScreen lang={lang} dict={dict} me={me} heading={text.heading}>
      <p className="mt-3 text-lg">{text.intro}</p>
      <p className="mt-2">
        <Link href={`/${lang}/admin/accounts/salaries/employees`} className={linkClass}>
          {text.employeesLink}
        </Link>
      </p>
      <form method="get" className="mt-4 flex flex-wrap items-end gap-3">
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
        <button type="submit" className={button}>
          {text.show}
        </button>
      </form>

      <h2 className="mt-8 text-2xl font-bold text-leaf-dark">{text.monthHeading.replace("{month}", name)}</h2>
      <p className="mt-2 text-lg font-semibold">
        {text.totals.replace("{paid}", formatRupees(total("paid"))).replace("{waiting}", formatRupees(total("waiting_approval")))}
      </p>
      {shown.length === 0 ? (
        <p className="mt-3 text-lg">{text.noEmployees}</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {shown.map((e) => {
            const salary = current.find((s) => s.employee_id === e.id);
            return (
              <li key={e.id} className={`rounded-xl border-2 bg-white p-4 ${salary?.status === "waiting_approval" ? "border-saffron" : "border-sand"}`}>
                <p className="text-lg font-semibold">{e.name}</p>
                <p className="text-ink-soft">
                  {text.row.replace("{job}", e.job_title).replace("{amount}", formatRupees(e.monthly_salary))}
                </p>
                <p className="mt-1 font-semibold">{salary ? text.states[salary.status] : text.notYet}</p>
                {salary ? (
                  <>
                    <p>{text.netLine.replace("{amount}", formatRupees(salary.net)).replace("{date}", plainDate(salary.paid_on))}</p>
                    <Link
                      href={`/${lang}/admin/accounts/salaries/payslip/${salary.id}`}
                      aria-label={text.openPayslipLabel.replace("{name}", e.name).replace("{month}", name)}
                      className={linkClass}
                    >
                      {text.openPayslip}
                    </Link>
                  </>
                ) : e.active ? (
                  <p className="mt-2">
                    <Link
                      href={`/${lang}/admin/accounts/salaries/pay/${e.id}?month=${month}`}
                      aria-label={text.recordLabel.replace("{name}", e.name).replace("{month}", name)}
                      className={button}
                    >
                      {text.record}
                    </Link>
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </AccountsScreen>
  );
}
