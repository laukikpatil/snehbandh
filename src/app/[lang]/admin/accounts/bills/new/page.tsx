import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getSettings, listAccounts, listCategories } from "@/lib/accounts/accountsData";
import { billMethods } from "@/lib/accounts/billForms";
import { getSubmission } from "@/lib/accounts/billsData";
import { todayInIndia } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canSeeAccounts } from "@/lib/staff/roles";
import { AccountsForm, type FormField } from "../../AccountsForm";
import { AccountsScreen } from "../../AccountsScreen";
import { saveBill } from "../../billActions";
import { accountLabel, formText } from "../../formText";

export default async function NewBillPage({ params, searchParams }: PageProps<"/[lang]/admin/accounts/bills/new">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <NewBill lang={lang} dict={dict.admin} from={searchParams.then((s) => (typeof s.from === "string" ? s.from : null))} />
    </Suspense>
  );
}

async function NewBill({ lang, dict, from }: { lang: string; dict: Dictionary["admin"]; from: Promise<string | null> }) {
  const me = await requireStaff(lang);
  const text = dict.bills.form;
  if (!canSeeAccounts(me)) return <AccountsScreen lang={lang} dict={dict} me={me} heading={text.heading}>{null}</AccountsScreen>;
  const today = todayInIndia(new Date());
  const submissionId = await from;
  const [accounts, categories, settings, submission] = await Promise.all([
    listAccounts(),
    listCategories(),
    getSettings(),
    submissionId ? getSubmission(submissionId) : null,
  ]);
  const sent = submission?.status === "new" ? submission : null;
  const paidNow = { field: "paidNow", value: "yes" };
  const fields: FormField[] = [
    sent ? { kind: "hidden", name: "from" } : { kind: "photo", name: "photo", label: text.photo, hint: text.photoHint, optional: true },
    { kind: "text", name: "vendor", label: text.vendor, hint: text.vendorHint },
    { kind: "text", name: "billNumber", label: text.billNumber, hint: text.billNumberHint, optional: true },
    { kind: "text", name: "billDate", label: text.billDate, type: "date", max: today },
    { kind: "text", name: "dueDate", label: text.dueDate, hint: text.dueDateHint, type: "date", optional: true },
    {
      kind: "select",
      name: "category",
      label: text.category,
      options: categories.filter((c) => c.active && c.direction === "out").map((c) => ({ value: c.id, label: c.name })),
    },
    { kind: "text", name: "description", label: text.description, hint: text.descriptionHint },
    { kind: "text", name: "amount", label: text.amount, hint: text.amountHint, numeric: true },
    { kind: "text", name: "gstAmount", label: text.gstAmount, hint: text.gstAmountHint, numeric: true, optional: true },
    { kind: "text", name: "gstin", label: text.gstin, hint: text.gstinHint, optional: true },
    {
      kind: "choice",
      name: "paidNow",
      label: text.paidNow,
      options: (["yes", "no"] as const).map((v) => ({ value: v, label: text.paidNowOptions[v] })),
    },
    { kind: "heading", name: "paymentHeading", label: text.paymentHeading, showWhen: paidNow },
    { kind: "text", name: "paidOn", label: text.paidOn, type: "date", max: today, showWhen: paidNow },
    {
      kind: "select",
      name: "account",
      label: text.account,
      options: accounts.filter((a) => a.active).map((a) => ({ value: a.id, label: accountLabel(dict, a) })),
      showWhen: paidNow,
    },
    { kind: "choice", name: "method", label: text.method, options: billMethods.map((m) => ({ value: m, label: text.methods[m] })), showWhen: paidNow },
    { kind: "text", name: "reference", label: text.reference, hint: text.referenceHint, optional: true, showWhen: paidNow },
    { kind: "confirm", name: "sameAnyway", label: text.sameAnyway },
  ];

  return (
    <AccountsScreen lang={lang} dict={dict} me={me} heading={text.heading}>
      <p className="mt-3 text-lg">{text.intro}</p>
      {sent ? (
        <figure className="mt-4 rounded-xl border-2 border-sand bg-white p-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- a private photo served to signed-in staff only */}
          <img
            src={`/${lang}/admin/accounts/photo/${sent.photo_path}`}
            alt={text.photoFromInbox}
            className="max-h-96 w-auto rounded-lg"
          />
          <figcaption className="mt-2 text-lg">
            {text.fromInbox.replace("{email}", sent.submitted_by).replace("{note}", sent.note)}
          </figcaption>
        </figure>
      ) : null}
      <p className="mt-3 text-lg">{text.approvalNote.replace("{limit}", formatRupees(settings?.approval_limit ?? 10000))}</p>
      <AccountsForm
        action={saveBill.bind(null, lang)}
        start={{
          billDate: today,
          paidOn: today,
          ...(sent ? { from: sent.id, amount: sent.amount ? String(sent.amount) : "", description: sent.note } : {}),
        }}
        submit={{ label: text.save, pendingLabel: text.saving }}
        text={formText(dict, { checkFirst: text.checkFirst })}
        fields={fields}
      />
    </AccountsScreen>
  );
}
