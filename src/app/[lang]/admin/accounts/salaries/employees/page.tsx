import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listEmployees } from "@/lib/accounts/salariesData";
import { plainDate } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canManageStaff, canSeeAccounts } from "@/lib/staff/roles";
import { AccountsForm } from "../../AccountsForm";
import { AccountsScreen, linkClass } from "../../AccountsScreen";
import { formText } from "../../formText";
import { saveEmployeeForm } from "../../salaryActions";
import { employeeFields } from "./employeeFields";

export default async function EmployeesPage({ params }: PageProps<"/[lang]/admin/accounts/salaries/employees">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <Employees lang={lang} dict={dict.admin} />
    </Suspense>
  );
}

async function Employees({ lang, dict }: { lang: string; dict: Dictionary["admin"] }) {
  const me = await requireStaff(lang);
  const text = dict.salaries.employees;
  if (!canSeeAccounts(me)) return <AccountsScreen lang={lang} dict={dict} me={me} heading={text.heading}>{null}</AccountsScreen>;
  const employees = await listEmployees();
  const sorted = [...employees].sort((a, b) => Number(b.active) - Number(a.active));
  return (
    <AccountsScreen lang={lang} dict={dict} me={me} heading={text.heading}>
      <p className="mt-3 text-lg">{text.intro}</p>
      <p className="mt-2">
        <Link href={`/${lang}/admin/accounts/salaries`} className={linkClass}>
          {dict.salaries.heading}
        </Link>
      </p>
      {sorted.length === 0 ? (
        <p className="mt-4 text-lg">{text.empty}</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {sorted.map((e) => (
            <li key={e.id} className="rounded-xl border-2 border-sand bg-white p-4">
              <p className="text-lg font-semibold">
                {e.name}
                {e.active ? "" : ` · ${text.left}`}
              </p>
              <p>
                {text.row
                  .replace("{job}", e.job_title)
                  .replace("{date}", plainDate(e.joined_on))
                  .replace("{amount}", formatRupees(e.monthly_salary))}
              </p>
              <Link
                href={`/${lang}/admin/accounts/salaries/employees/${e.id}`}
                aria-label={text.openLabel.replace("{name}", e.name)}
                className={linkClass}
              >
                {text.open}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <section aria-labelledby="add-heading" className="mt-8 max-w-2xl">
        <h2 id="add-heading" className="text-2xl font-bold text-leaf-dark">
          {text.addHeading}
        </h2>
        {canManageStaff(me.role) ? (
          <AccountsForm
            action={saveEmployeeForm.bind(null, lang, null)}
            submit={{ label: text.save, pendingLabel: text.saving }}
            text={formText(dict)}
            fields={employeeFields(dict)}
          />
        ) : (
          <p className="mt-2 text-lg">{text.superOnly}</p>
        )}
      </section>
    </AccountsScreen>
  );
}
