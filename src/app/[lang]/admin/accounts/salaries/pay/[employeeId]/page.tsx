import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { listAccounts } from "@/lib/accounts/accountsData";
import { advanceLeft, salaryAmounts, salaryMethods } from "@/lib/accounts/salaryForms";
import { getEmployee } from "@/lib/accounts/salariesData";
import { todayInIndia } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { chosenMonth, monthName, monthOf } from "@/lib/reports/report";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canSeeAccounts } from "@/lib/staff/roles";
import { AccountsForm, type FormField } from "../../../AccountsForm";
import { AccountsScreen } from "../../../AccountsScreen";
import { accountLabel, formText } from "../../../formText";
import { saveSalary } from "../../../salaryActions";

// The amounts copied from the last salary, so a month's run is quick to check.
const repeated = ["pf", "esi", "professionalTax", "tds", "otherDeduction"] as const;
const column = { pf: "pf", esi: "esi", professionalTax: "professional_tax", tds: "tds", otherDeduction: "other_deduction" } as const;

// Waits inside the staff layout's "Loading…" while the employee is read.
export default async function PayPage({ params, searchParams }: PageProps<"/[lang]/admin/accounts/salaries/pay/[employeeId]">) {
  const { lang, employeeId } = await params;
  if (!isLocale(lang)) notFound();
  const admin = (await getDictionary(lang)).admin;
  const me = await requireStaff(lang);
  const text = admin.salaries.pay;
  if (!canSeeAccounts(me)) return <AccountsScreen lang={lang} dict={admin} me={me} heading={text.heading}>{null}</AccountsScreen>;
  const [employee, accounts, query] = await Promise.all([getEmployee(employeeId), listAccounts(), searchParams]);
  if (!employee || !employee.active) {
    return (
      <AccountsScreen lang={lang} dict={admin} me={me} heading={text.heading}>
        <p className="mt-3 text-lg">{text.notFound}</p>
      </AccountsScreen>
    );
  }
  const today = todayInIndia(new Date());
  const month = chosenMonth(typeof query.month === "string" ? query.month : undefined, monthOf(today));
  const left = advanceLeft(employee.staff_advances, employee.salaries);
  const last = employee.salaries
    .filter((s) => s.status === "paid" || s.status === "waiting_approval")
    .sort((a, b) => b.month.localeCompare(a.month))[0];
  const start: Record<string, string> = { month, paidOn: today };
  if (last) {
    for (const k of repeated) if (last[column[k]] > 0) start[k] = String(last[column[k]]);
    start.account = last.account_id;
    start.method = last.method;
  }
  const amount = (name: (typeof salaryAmounts)[number], hint?: string): FormField => ({
    kind: "text",
    name,
    label: text[name],
    hint: hint ?? text.amountHint,
    numeric: true,
    optional: true,
  });

  return (
    <AccountsScreen
      lang={lang}
      dict={admin}
      me={me}
      heading={text.title.replace("{name}", employee.name).replace("{month}", monthName(month))}
    >
      <p className="mt-3 text-lg">{text.intro.replace("{amount}", formatRupees(employee.monthly_salary))}</p>
      {last ? <p className="mt-2 text-lg">{text.fromLast}</p> : null}
      <p className="mt-2 text-lg">{text.approvalNote}</p>
      <AccountsForm
        action={saveSalary.bind(null, lang, employee.id)}
        start={start}
        submit={{ label: text.save, pendingLabel: text.saving }}
        text={{ ...formText(admin, { checkFirst: text.checkFirst }), optional: text.optional, choose: text.choose }}
        fields={[
          { kind: "hidden", name: "month" },
          { kind: "heading", name: "earningsHeading", label: text.earningsHeading },
          amount("overtime"),
          { kind: "heading", name: "deductionsHeading", label: text.deductionsHeading },
          amount("leaveDeduction"),
          amount("pf"),
          amount("esi"),
          amount("professionalTax"),
          amount("tds"),
          amount("advanceRecovery", text.advanceRecoveryHint.replace("{amount}", formatRupees(left))),
          amount("otherDeduction"),
          { kind: "text", name: "note", label: text.note, hint: text.noteHint, optional: true },
          { kind: "heading", name: "paymentHeading", label: text.paymentHeading },
          { kind: "text", name: "paidOn", label: text.paidOn, type: "date", max: today },
          {
            kind: "select",
            name: "account",
            label: text.account,
            options: accounts.filter((a) => a.active).map((a) => ({ value: a.id, label: accountLabel(admin, a) })),
          },
          { kind: "choice", name: "method", label: text.method, options: salaryMethods.map((m) => ({ value: m, label: text.methods[m] })) },
          { kind: "text", name: "reference", label: text.reference, hint: text.referenceHint, optional: true },
        ]}
      />
    </AccountsScreen>
  );
}
