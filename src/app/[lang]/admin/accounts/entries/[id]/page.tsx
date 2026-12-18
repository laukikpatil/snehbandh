import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { getEntry, listAccounts, listCategories } from "@/lib/accounts/accountsData";
import { plainDate } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canSeeAccounts } from "@/lib/staff/roles";
import { AccountsForm } from "../../AccountsForm";
import { AccountsScreen } from "../../AccountsScreen";
import { cancelMoneyEntry } from "../../actions";
import { accountLabel, formText } from "../../formText";

// Waits inside the staff layout's "Loading…" while the entry is read.
export default async function EntryPage({ params }: PageProps<"/[lang]/admin/accounts/entries/[id]">) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const admin = (await getDictionary(lang)).admin;
  const me = await requireStaff(lang);
  const text = admin.accounts.entry;
  if (!canSeeAccounts(me)) {
    return <AccountsScreen lang={lang} dict={admin} me={me} heading={admin.accounts.heading}>{null}</AccountsScreen>;
  }
  const entry = await getEntry(id);
  if (!entry) {
    return (
      <AccountsScreen lang={lang} dict={admin} me={me} heading={admin.accounts.heading}>
        <p className="mt-3 text-lg">{text.notFound}</p>
      </AccountsScreen>
    );
  }
  const [accounts, categories] = await Promise.all([listAccounts(), listCategories()]);
  const accountName = (accountId: string | null) => {
    const account = accounts.find((a) => a.id === accountId);
    return account ? accountLabel(admin, account) : "";
  };
  const income = entry.kind === "income";
  const cancelled = entry.status === "cancelled";
  const rows: [string, string | null][] = [
    [text.date, plainDate(entry.entry_date)],
    [text.amount, formatRupees(entry.amount)],
    ...(income
      ? ([
          [text.account, accountName(entry.account_id)],
          [text.category, categories.find((c) => c.id === entry.category_id)?.name ?? ""],
          [text.method, entry.method ? admin.accounts.form.methods[entry.method] : null],
          [text.party, entry.party],
        ] as [string, string | null][])
      : ([
          [text.from, accountName(entry.account_id)],
          [text.to, accountName(entry.to_account_id)],
        ] as [string, string | null][])),
    [text.description, entry.description],
    [text.reference, entry.reference],
  ];

  return (
    <AccountsScreen lang={lang} dict={admin} me={me} heading={income ? text.incomeTitle : text.transferTitle}>
      {cancelled ? (
        <p className="mt-3 rounded-xl border-4 border-saffron bg-white p-3 text-lg font-semibold">
          {text.cancelledNotice.replace("{reason}", entry.cancel_reason ?? "")}
        </p>
      ) : null}
      <dl className="mt-4 space-y-3 rounded-xl border-2 border-sand bg-white p-4">
        {rows
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label}>
              <dt className="font-semibold">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>
      <p className="mt-3 text-ink-soft">{text.recordedBy.replace("{email}", entry.created_by)}</p>
      {cancelled ? null : (
        <section aria-labelledby="cancel-heading" className="mt-8">
          <h2 id="cancel-heading" className="text-2xl font-bold text-leaf-dark">
            {text.cancelHeading}
          </h2>
          <p className="mt-2 text-lg">{text.cancelHint}</p>
          <AccountsForm
            action={cancelMoneyEntry.bind(null, lang, entry.id)}
            submit={{ label: text.cancel, pendingLabel: text.cancelling }}
            text={formText(admin)}
            fields={[{ kind: "text", name: "reason", label: text.cancelReason, multiline: true }]}
          />
        </section>
      )}
    </AccountsScreen>
  );
}
