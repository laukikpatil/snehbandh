import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { listAccounts, listCategories } from "@/lib/accounts/accountsData";
import { billMethods, billProgress } from "@/lib/accounts/billForms";
import { getBill } from "@/lib/accounts/billsData";
import { plainDate, todayInIndia } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canManageStaff, canSeeAccounts } from "@/lib/staff/roles";
import { AccountsForm } from "../../AccountsForm";
import { AccountsScreen, linkClass } from "../../AccountsScreen";
import { ActionButton } from "../../ActionButton";
import { approvePayment, cancelPayment, cancelWholeBill, payBill, rejectPayment } from "../../billActions";
import { accountLabel, formText } from "../../formText";

const sectionHeading = "text-2xl font-bold text-leaf-dark";

// Waits inside the staff layout's "Loading…" while the bill is read.
export default async function BillPage({ params, searchParams }: PageProps<"/[lang]/admin/accounts/bills/[id]">) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const admin = (await getDictionary(lang)).admin;
  const me = await requireStaff(lang);
  const text = admin.bills.bill;
  if (!canSeeAccounts(me)) {
    return <AccountsScreen lang={lang} dict={admin} me={me} heading={admin.bills.heading}>{null}</AccountsScreen>;
  }
  const bill = await getBill(id);
  if (!bill) {
    return (
      <AccountsScreen lang={lang} dict={admin} me={me} heading={admin.bills.heading}>
        <p className="mt-3 text-lg">{text.notFound}</p>
      </AccountsScreen>
    );
  }
  const [accounts, categories, query] = await Promise.all([listAccounts(), listCategories(), searchParams]);
  const today = todayInIndia(new Date());
  const progress = billProgress(bill.amount, bill.bill_payments);
  const cancelled = bill.status === "cancelled";
  const superAdmin = canManageStaff(me.role);
  const accountName = (accountId: string) => {
    const account = accounts.find((a) => a.id === accountId);
    return account ? accountLabel(admin, account) : "";
  };
  const form = admin.bills.form;
  const rows: [string, string | null][] = [
    [text.billNumber, bill.bill_number],
    [text.billDate, plainDate(bill.bill_date)],
    [text.dueDate, bill.due_date ? plainDate(bill.due_date) : null],
    [text.category, categories.find((c) => c.id === bill.category_id)?.name ?? ""],
    [text.description, bill.description],
    [text.amount, formatRupees(bill.amount)],
    [text.gstAmount, bill.gst_amount !== null ? formatRupees(bill.gst_amount) : null],
    [text.gstin, bill.vendor_gstin],
  ];
  const payments = [...bill.bill_payments].sort((a, b) => a.created_at.localeCompare(b.created_at));

  return (
    <AccountsScreen lang={lang} dict={admin} me={me} heading={text.title.replace("{vendor}", bill.vendor)}>
      <p>
        <Link href={`/${lang}/admin/accounts/bills`} className={linkClass}>
          {text.back}
        </Link>
      </p>
      {query.waiting === "1" ? (
        <p role="status" className="mt-3 rounded-xl border-2 border-leaf bg-white p-3 text-lg font-semibold">
          {text.savedWaiting}
        </p>
      ) : null}
      {cancelled ? (
        <p className="mt-3 rounded-xl border-4 border-saffron bg-white p-3 text-lg font-semibold">
          {text.cancelledNotice.replace("{reason}", bill.cancel_reason ?? "")}
        </p>
      ) : (
        <p className="mt-3 text-xl font-semibold">
          {admin.bills.states[progress.state]} ·{" "}
          {text.summary.replace("{paid}", formatRupees(progress.paid)).replace("{left}", formatRupees(progress.left))}
          {progress.waiting > 0 ? ` · ${text.waitingSummary.replace("{amount}", formatRupees(progress.waiting))}` : ""}
        </p>
      )}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <dl className="space-y-3 rounded-xl border-2 border-sand bg-white p-4">
          {rows
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <div key={label}>
                <dt className="font-semibold">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          <div>
            <dt className="font-semibold">{text.recordedByLabel}</dt>
            <dd>{bill.created_by}</dd>
          </div>
        </dl>
        <section aria-labelledby="photo-heading" className="rounded-xl border-2 border-sand bg-white p-4">
          <h2 id="photo-heading" className="text-xl font-bold">
            {text.photo}
          </h2>
          {bill.photo_path ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- a private photo served to signed-in staff only */}
              <img
                src={`/${lang}/admin/accounts/photo/${bill.photo_path}`}
                alt={text.photoAlt.replace("{vendor}", bill.vendor)}
                className="mt-2 max-h-96 w-auto rounded-lg"
              />
              <a href={`/${lang}/admin/accounts/photo/${bill.photo_path}`} className={linkClass}>
                {text.openPhoto}
              </a>
            </>
          ) : (
            <p className="mt-2">{text.noPhoto}</p>
          )}
        </section>
      </div>

      <section aria-labelledby="payments-heading" className="mt-8">
        <h2 id="payments-heading" className={sectionHeading}>
          {text.paymentsHeading}
        </h2>
        {payments.length === 0 ? (
          <p className="mt-3 text-lg">{text.noPayments}</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {payments.map((p) => {
              const waiting = p.status === "waiting_approval";
              return (
                <li
                  key={p.id}
                  id={`payment-${p.id}`}
                  className={`rounded-xl border-2 bg-white p-4 ${waiting ? "border-saffron" : "border-sand"}`}
                >
                  <p className="text-lg font-semibold">{text.paymentStatus[p.status]}</p>
                  <p className="text-lg">
                    {text.paymentRow
                      .replace("{amount}", formatRupees(p.amount))
                      .replace("{date}", plainDate(p.paid_on))
                      .replace("{account}", accountName(p.account_id))
                      .replace("{method}", form.methods[p.method])}
                    {p.reference ? ` · ${p.reference}` : ""}
                  </p>
                  {p.reason ? <p>{text.paymentReason.replace("{reason}", p.reason)}</p> : null}
                  <p className="text-ink-soft">{text.paymentBy.replace("{email}", p.created_by)}</p>
                  {p.decided_by ? <p className="text-ink-soft">{text.decidedBy.replace("{email}", p.decided_by)}</p> : null}
                  {waiting && superAdmin && p.created_by !== me.email ? (
                    <div className="mt-3 space-y-4">
                      <ActionButton
                        action={approvePayment.bind(null, lang, p.id)}
                        label={text.approve}
                        pendingLabel={text.approving}
                        results={admin.accounts.results}
                      />
                      <AccountsForm
                        action={rejectPayment.bind(null, lang, p.id)}
                        submit={{ label: text.reject, pendingLabel: text.rejecting }}
                        text={formText(admin)}
                        fields={[{ kind: "text", name: "reason", label: text.rejectReason, multiline: true }]}
                      />
                    </div>
                  ) : waiting ? (
                    <p className="mt-2 font-semibold">{p.created_by === me.email && superAdmin ? text.ownWaiting : text.waitingForSuper}</p>
                  ) : null}
                  {p.status === "paid" ? (
                    <details className="mt-3">
                      <summary className="inline-flex min-h-12 cursor-pointer items-center font-semibold text-leaf underline underline-offset-4">
                        {text.cancelPayment}
                      </summary>
                      <AccountsForm
                        action={cancelPayment.bind(null, lang, p.id)}
                        submit={{ label: text.cancelPayment, pendingLabel: text.cancellingPayment }}
                        text={formText(admin)}
                        fields={[{ kind: "text", name: "reason", label: text.cancelPaymentReason, multiline: true }]}
                      />
                    </details>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {!cancelled && progress.left > 0 ? (
        <section aria-labelledby="pay-heading" className="mt-8">
          <h2 id="pay-heading" className={sectionHeading}>
            {text.payHeading}
          </h2>
          <p className="mt-2 text-lg">{text.payHint}</p>
          <AccountsForm
            action={payBill.bind(null, lang, bill.id)}
            start={{ paidOn: today, amount: String(progress.left) }}
            submit={{ label: text.savePayment, pendingLabel: form.saving }}
            text={formText(admin)}
            fields={[
              { kind: "text", name: "paidOn", label: form.paidOn, type: "date", max: today },
              {
                kind: "select",
                name: "account",
                label: form.account,
                options: accounts.filter((a) => a.active).map((a) => ({ value: a.id, label: accountLabel(admin, a) })),
              },
              { kind: "text", name: "amount", label: text.payAmount, numeric: true },
              { kind: "choice", name: "method", label: form.method, options: billMethods.map((m) => ({ value: m, label: form.methods[m] })) },
              { kind: "text", name: "reference", label: form.reference, hint: form.referenceHint, optional: true },
            ]}
          />
        </section>
      ) : null}

      {!cancelled && payments.every((p) => p.status === "rejected" || p.status === "cancelled") ? (
        <section aria-labelledby="cancel-heading" className="mt-8">
          <h2 id="cancel-heading" className={sectionHeading}>
            {text.cancelHeading}
          </h2>
          <p className="mt-2 text-lg">{text.cancelHint}</p>
          <AccountsForm
            action={cancelWholeBill.bind(null, lang, bill.id)}
            submit={{ label: text.cancel, pendingLabel: text.cancelling }}
            text={formText(admin)}
            fields={[{ kind: "text", name: "reason", label: text.cancelReason, multiline: true }]}
          />
        </section>
      ) : null}
    </AccountsScreen>
  );
}
