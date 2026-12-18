import Link from "next/link";
import { notFound } from "next/navigation";
import { organisation } from "@/content/organisation";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { getSalary } from "@/lib/accounts/salariesData";
import { plainDate } from "@/lib/dates";
import { formatRupees, rupeesInWords } from "@/lib/money";
import { monthName } from "@/lib/reports/report";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canManageStaff, canSeeAccounts } from "@/lib/staff/roles";
import { PrintButton } from "../../../../payments/PrintButton";
import { AccountsForm } from "../../../AccountsForm";
import { AccountsScreen, linkClass } from "../../../AccountsScreen";
import { ActionButton } from "../../../ActionButton";
import { formText } from "../../../formText";
import { approveStaffPayment, cancelStaffPaymentForm, rejectStaffPayment } from "../../../salaryActions";

const sectionHeading = "text-2xl font-bold text-leaf-dark";

const sum = (rows: [string, number][]) => rows.reduce((total, [, v]) => total + v, 0);

/** One side of the payslip: the amounts that are not zero, then the total. */
function Amounts({ caption, rows, total }: { caption: string; rows: [string, number][]; total: string }) {
  return (
    <table className="w-full self-start border-collapse">
      <caption className="text-left text-xl font-bold">{caption}</caption>
      <tbody>
        {rows
          .filter(([, v]) => v > 0)
          .map(([label, value]) => (
            <tr key={label} className="border-b border-sand">
              <th scope="row" className="py-1 text-left font-normal">
                {label}
              </th>
              <td className="py-1 text-right">{formatRupees(value)}</td>
            </tr>
          ))}
        <tr>
          <th scope="row" className="py-1 text-left font-semibold">
            {total}
          </th>
          <td className="py-1 text-right font-semibold">{formatRupees(sum(rows))}</td>
        </tr>
      </tbody>
    </table>
  );
}

// Waits inside the staff layout's "Loading…" while the salary is read.
export default async function PayslipPage({ params, searchParams }: PageProps<"/[lang]/admin/accounts/salaries/payslip/[id]">) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const admin = dict.admin;
  const me = await requireStaff(lang);
  const text = admin.salaries.payslip;
  if (!canSeeAccounts(me)) return <AccountsScreen lang={lang} dict={admin} me={me} heading={text.title}>{null}</AccountsScreen>;
  const [salary, query] = await Promise.all([getSalary(id), searchParams]);
  if (!salary) {
    return (
      <AccountsScreen lang={lang} dict={admin} me={me} heading={text.title}>
        <p className="mt-3 text-lg">{text.notFound}</p>
      </AccountsScreen>
    );
  }
  const month = monthName(salary.month.slice(0, 7));
  const earnings: [string, number][] = [
    [text.base, salary.base],
    [text.overtime, salary.overtime],
  ];
  const deductions: [string, number][] = [
    [text.leaveDeduction, salary.leave_deduction],
    [text.pf, salary.pf],
    [text.esi, salary.esi],
    [text.professionalTax, salary.professional_tax],
    [text.tds, salary.tds],
    [text.advanceRecovery, salary.advance_recovery],
    [text.otherDeduction, salary.other_deduction],
  ];
  const waiting = salary.status === "waiting_approval";
  const superAdmin = canManageStaff(me.role);
  const missing = dict.placeholder.toBeAdded;

  return (
    <AccountsScreen lang={lang} dict={admin} me={me} heading={text.heading.replace("{month}", month)}>
      <p className="print:hidden">
        <Link href={`/${lang}/admin/accounts/salaries?month=${salary.month.slice(0, 7)}`} className={linkClass}>
          {text.back}
        </Link>
      </p>
      {query.waiting === "1" ? (
        <p role="status" className="mt-3 rounded-xl border-2 border-leaf bg-white p-3 text-lg font-semibold print:hidden">
          {text.savedWaiting}
        </p>
      ) : null}
      <div className="mt-3 space-y-1 text-lg print:hidden">
        <p className="font-semibold">{text.stateLine.replace("{state}", text.states[salary.status])}</p>
        {salary.reason ? <p>{text.reason.replace("{reason}", salary.reason)}</p> : null}
        <p className="text-ink-soft">{text.recordedBy.replace("{email}", salary.created_by)}</p>
        {salary.decided_by ? <p className="text-ink-soft">{text.decidedBy.replace("{email}", salary.decided_by)}</p> : null}
      </div>
      <div className="mt-4 print:hidden">
        <PrintButton label={text.print} />
      </div>

      <article
        aria-label={`${text.title}: ${salary.employees.name}, ${month}`}
        className="relative mt-6 max-w-3xl rounded-xl border-2 border-ink-soft bg-white p-5 text-ink print:mt-0 print:border-0 print:p-0"
      >
        <header className="border-b-2 border-sand pb-4 text-center">
          <p className="text-2xl font-bold text-leaf-dark">{dict.site.name}</p>
          <p className="font-semibold">
            {organisation.legalName ?? (
              <span className="rounded border-2 border-dashed border-saffron px-1">{admin.receipt.legalNamePlaceholder}</span>
            )}
          </p>
          <p>{dict.address.lines.join(", ")}</p>
          <p>{admin.receipt.pan.replace("{value}", organisation.pan ?? missing)}</p>
        </header>
        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-2xl font-bold">{text.heading.replace("{month}", month)}</h2>
          {salary.status === "cancelled" || salary.status === "rejected" ? (
            <p className="rounded border-4 border-ink px-3 py-1 text-xl font-bold tracking-widest">{text.cancelledStamp}</p>
          ) : null}
        </div>
        <dl className="mt-2 grid gap-x-4 sm:grid-cols-2">
          <div className="flex gap-2">
            <dt className="font-semibold">{text.employee}:</dt>
            <dd>{salary.employees.name}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="font-semibold">{text.job}:</dt>
            <dd>{salary.employees.job_title}</dd>
          </div>
        </dl>
        <div className="mt-4 grid gap-6 sm:grid-cols-2">
          <Amounts caption={text.earnings} rows={earnings} total={text.totalEarnings} />
          <Amounts caption={text.deductions} rows={deductions} total={text.totalDeductions} />
        </div>
        <div className="mt-4 border-t-2 border-sand pt-3">
          <p className="text-2xl font-bold">
            {text.net}: {formatRupees(salary.net)}
          </p>
          <p>
            {text.inWords}: {rupeesInWords(salary.net)}
          </p>
          <p className="mt-2">
            {text.paid.replace("{date}", plainDate(salary.paid_on)).replace("{method}", text.methods[salary.method])}
            {salary.reference ? ` · ${salary.reference}` : ""}
          </p>
          {salary.note ? <p>{text.note.replace("{note}", salary.note)}</p> : null}
        </div>
      </article>

      {waiting && superAdmin && salary.created_by !== me.email ? (
        <div className="mt-6 max-w-2xl space-y-4 print:hidden">
          <ActionButton
            action={approveStaffPayment.bind(null, lang, "salaries", salary.id)}
            label={text.approve}
            pendingLabel={text.approving}
            results={admin.accounts.results}
          />
          <AccountsForm
            action={rejectStaffPayment.bind(null, lang, "salaries", salary.id)}
            submit={{ label: text.reject, pendingLabel: text.rejecting }}
            text={formText(admin)}
            fields={[{ kind: "text", name: "reason", label: text.rejectReason, multiline: true }]}
          />
        </div>
      ) : waiting ? (
        <p className="mt-6 text-lg font-semibold print:hidden">{superAdmin ? text.ownWaiting : text.waitingForSuper}</p>
      ) : null}

      {salary.status === "paid" ? (
        <section aria-labelledby="cancel-heading" className="mt-8 max-w-2xl print:hidden">
          <h2 id="cancel-heading" className={sectionHeading}>
            {text.cancelHeading}
          </h2>
          <p className="mt-2 text-lg">{text.cancelHint}</p>
          <AccountsForm
            action={cancelStaffPaymentForm.bind(null, lang, "salaries", salary.id)}
            submit={{ label: text.cancel, pendingLabel: text.cancelling }}
            text={formText(admin)}
            fields={[{ kind: "text", name: "reason", label: text.cancelReason, multiline: true }]}
          />
        </section>
      ) : null}
    </AccountsScreen>
  );
}
