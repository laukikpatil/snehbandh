import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { listAccounts } from "@/lib/accounts/accountsData";
import { advanceLeft, salaryMethods } from "@/lib/accounts/salaryForms";
import { getEmployee } from "@/lib/accounts/salariesData";
import { plainDate, todayInIndia } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { monthName } from "@/lib/reports/report";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canManageStaff, canSeeAccounts } from "@/lib/staff/roles";
import { AccountsForm } from "../../../AccountsForm";
import { AccountsScreen, linkClass } from "../../../AccountsScreen";
import { ActionButton } from "../../../ActionButton";
import { accountLabel, formText } from "../../../formText";
import {
  approveStaffPayment,
  cancelStaffPaymentForm,
  rejectStaffPayment,
  saveAdvance,
  saveEmployeeForm,
  toggleEmployee,
} from "../../../salaryActions";
import { employeeFields } from "../employeeFields";

const sectionHeading = "text-2xl font-bold text-leaf-dark";

// Waits inside the staff layout's "Loading…" while the employee is read.
export default async function EmployeePage({ params }: PageProps<"/[lang]/admin/accounts/salaries/employees/[id]">) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const admin = (await getDictionary(lang)).admin;
  const me = await requireStaff(lang);
  const text = admin.salaries.employee;
  const heading = admin.salaries.employees.heading;
  if (!canSeeAccounts(me)) return <AccountsScreen lang={lang} dict={admin} me={me} heading={heading}>{null}</AccountsScreen>;
  const [employee, accounts] = await Promise.all([getEmployee(id), listAccounts()]);
  if (!employee) {
    return (
      <AccountsScreen lang={lang} dict={admin} me={me} heading={heading}>
        <p className="mt-3 text-lg">{text.notFound}</p>
      </AccountsScreen>
    );
  }
  const superAdmin = canManageStaff(me.role);
  const today = todayInIndia(new Date());
  const left = advanceLeft(employee.staff_advances, employee.salaries);
  const accountName = (accountId: string) => {
    const account = accounts.find((a) => a.id === accountId);
    return account ? accountLabel(admin, account) : "";
  };
  const ticked = (["pf", "esi", "professional_tax"] as const).filter((k) => employee[k]);
  const deductionNames = { pf: admin.salaries.employees.pf, esi: admin.salaries.employees.esi, professional_tax: admin.salaries.employees.professionalTax };
  const rows: [string, string][] = [
    [text.job, employee.job_title],
    [text.joinedOn, plainDate(employee.joined_on)],
    [text.monthlySalary, formatRupees(employee.monthly_salary)],
    [text.deductions, ticked.length ? ticked.map((k) => deductionNames[k]).join(", ") : text.none],
    [text.status, employee.active ? text.yes : text.no],
  ];
  const salaries = [...employee.salaries].sort((a, b) => b.month.localeCompare(a.month));
  const advances = [...employee.staff_advances].sort((a, b) => b.created_at.localeCompare(a.created_at));

  return (
    <AccountsScreen lang={lang} dict={admin} me={me} heading={employee.name}>
      <p>
        <Link href={`/${lang}/admin/accounts/salaries/employees`} className={linkClass}>
          {text.back}
        </Link>
      </p>
      <dl className="mt-4 space-y-3 rounded-xl border-2 border-sand bg-white p-4">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="font-semibold">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xl font-semibold">{text.advanceLeft.replace("{amount}", formatRupees(left))}</p>

      <section aria-labelledby="salaries-heading" className="mt-8">
        <h2 id="salaries-heading" className={sectionHeading}>
          {text.salariesHeading}
        </h2>
        {salaries.length === 0 ? (
          <p className="mt-3 text-lg">{text.noSalaries}</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {salaries.map((s) => {
              const label = text.salaryRow
                .replace("{month}", monthName(s.month.slice(0, 7)))
                .replace("{amount}", formatRupees(s.net))
                .replace("{state}", admin.salaries.states[s.status]);
              return (
                <li key={s.id}>
                  <Link href={`/${lang}/admin/accounts/salaries/payslip/${s.id}`} className={linkClass}>
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="advances-heading" className="mt-8">
        <h2 id="advances-heading" className={sectionHeading}>
          {text.advancesHeading}
        </h2>
        {advances.length === 0 ? (
          <p className="mt-3 text-lg">{text.noAdvances}</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {advances.map((a) => {
              const waiting = a.status === "waiting_approval";
              return (
                <li key={a.id} id={`advance-${a.id}`} className={`rounded-xl border-2 bg-white p-4 ${waiting ? "border-saffron" : "border-sand"}`}>
                  <p className="text-lg font-semibold">{admin.salaries.states[a.status]}</p>
                  <p className="text-lg">
                    {text.advanceRow
                      .replace("{amount}", formatRupees(a.amount))
                      .replace("{date}", plainDate(a.given_on))
                      .replace("{account}", accountName(a.account_id))
                      .replace("{note}", a.note)}
                  </p>
                  {a.reason ? <p>{text.advanceReason.replace("{reason}", a.reason)}</p> : null}
                  <p className="text-ink-soft">{text.recordedBy.replace("{email}", a.created_by)}</p>
                  {a.decided_by ? <p className="text-ink-soft">{text.decidedBy.replace("{email}", a.decided_by)}</p> : null}
                  {waiting && superAdmin && a.created_by !== me.email ? (
                    <div className="mt-3 space-y-4">
                      <ActionButton
                        action={approveStaffPayment.bind(null, lang, "staff_advances", a.id)}
                        label={text.approve}
                        pendingLabel={text.approving}
                        results={admin.accounts.results}
                      />
                      <AccountsForm
                        action={rejectStaffPayment.bind(null, lang, "staff_advances", a.id)}
                        submit={{ label: text.reject, pendingLabel: text.rejecting }}
                        text={formText(admin)}
                        fields={[{ kind: "text", name: "reason", label: text.rejectReason, multiline: true }]}
                      />
                    </div>
                  ) : waiting ? (
                    <p className="mt-2 font-semibold">{superAdmin ? text.ownWaiting : text.waitingForSuper}</p>
                  ) : null}
                  {a.status === "paid" ? (
                    <details className="mt-3">
                      <summary className="inline-flex min-h-12 cursor-pointer items-center font-semibold text-leaf underline underline-offset-4">
                        {text.cancelAdvance}
                      </summary>
                      <AccountsForm
                        action={cancelStaffPaymentForm.bind(null, lang, "staff_advances", a.id)}
                        submit={{ label: text.cancelAdvance, pendingLabel: text.cancellingAdvance }}
                        text={formText(admin)}
                        fields={[{ kind: "text", name: "reason", label: text.cancelAdvanceReason, multiline: true }]}
                      />
                    </details>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {employee.active ? (
        <section aria-labelledby="give-heading" className="mt-8 max-w-2xl">
          <h2 id="give-heading" className={sectionHeading}>
            {text.giveHeading}
          </h2>
          <p className="mt-2 text-lg">{text.giveHint}</p>
          <AccountsForm
            action={saveAdvance.bind(null, lang, employee.id)}
            start={{ givenOn: today }}
            submit={{ label: text.saveAdvance, pendingLabel: text.savingAdvance }}
            text={formText(admin, { saved: text.advanceSaved })}
            fields={[
              { kind: "text", name: "givenOn", label: text.givenOn, type: "date", max: today },
              {
                kind: "select",
                name: "account",
                label: text.account,
                options: accounts.filter((x) => x.active).map((x) => ({ value: x.id, label: accountLabel(admin, x) })),
              },
              { kind: "text", name: "amount", label: text.amount, numeric: true },
              { kind: "choice", name: "method", label: text.method, options: salaryMethods.map((m) => ({ value: m, label: text.methods[m] })) },
              { kind: "text", name: "note", label: text.note, hint: text.noteHint },
            ]}
          />
        </section>
      ) : null}

      {superAdmin ? (
        <>
          <section aria-labelledby="change-heading" className="mt-8 max-w-2xl">
            <h2 id="change-heading" className={sectionHeading}>
              {text.changeHeading}
            </h2>
            <AccountsForm
              action={saveEmployeeForm.bind(null, lang, employee.id)}
              start={{
                name: employee.name,
                jobTitle: employee.job_title,
                joinedOn: employee.joined_on,
                monthlySalary: String(employee.monthly_salary),
                deductions: [employee.pf ? "pf" : "", employee.esi ? "esi" : "", employee.professional_tax ? "professionalTax" : ""].join(","),
              }}
              submit={{ label: admin.salaries.employees.save, pendingLabel: admin.salaries.employees.saving }}
              text={formText(admin, { saved: admin.salaries.employees.saved })}
              fields={employeeFields(admin)}
            />
          </section>
          <section aria-labelledby="stop-heading" className="mt-8">
            <h2 id="stop-heading" className={sectionHeading}>
              {text.stopHeading}
            </h2>
            <div className="mt-3">
              <ActionButton
                action={toggleEmployee.bind(null, lang, employee.id, !employee.active)}
                label={employee.active ? text.stop : text.restart}
                pendingLabel={text.stopping}
                results={admin.accounts.results}
                variant="secondary"
              />
            </div>
          </section>
        </>
      ) : null}
    </AccountsScreen>
  );
}
