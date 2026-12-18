import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listAccounts } from "@/lib/accounts/accountsData";
import { listCashCounts } from "@/lib/accounts/balancesData";
import { plainDate, todayInIndia } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canSeeAccounts } from "@/lib/staff/roles";
import { AccountsForm } from "../AccountsForm";
import { AccountsScreen } from "../AccountsScreen";
import { saveCashCount } from "../balanceActions";
import { accountLabel, countResult, formText } from "../formText";

export default async function CashCountPage({ params }: PageProps<"/[lang]/admin/accounts/cash-count">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <CashCount lang={lang} dict={dict.admin} />
    </Suspense>
  );
}

async function CashCount({ lang, dict }: { lang: string; dict: Dictionary["admin"] }) {
  const me = await requireStaff(lang);
  const text = dict.balances.cashCount;
  if (!canSeeAccounts(me)) return <AccountsScreen lang={lang} dict={dict} me={me} heading={text.heading}>{null}</AccountsScreen>;
  const today = todayInIndia(new Date());
  const [accounts, counts] = await Promise.all([listAccounts(), listCashCounts()]);
  const boxes = accounts.filter((a) => a.kind === "cash" && a.active);
  const names = new Map(accounts.map((a) => [a.id, accountLabel(dict, a)]));

  return (
    <AccountsScreen lang={lang} dict={dict} me={me} heading={text.heading}>
      <p className="mt-3 text-lg">{text.intro}</p>
      {boxes.length === 0 ? (
        <p className="mt-4 text-lg">{text.noCashBox}</p>
      ) : (
        <AccountsForm
          action={saveCashCount.bind(null, lang)}
          start={{ date: today, account: boxes.length === 1 ? boxes[0].id : "" }}
          submit={{ label: text.save, pendingLabel: text.saving }}
          text={formText(dict, { saved: text.saved })}
          fields={[
            { kind: "text", name: "date", label: text.date, type: "date", max: today },
            { kind: "select", name: "account", label: text.account, options: boxes.map((a) => ({ value: a.id, label: names.get(a.id) ?? a.name })) },
            { kind: "text", name: "counted", label: text.counted, hint: text.countedHint, numeric: true },
            { kind: "text", name: "note", label: text.note, hint: text.noteHint, optional: true, multiline: true },
          ]}
        />
      )}

      <h2 className="mt-8 text-2xl font-bold text-leaf-dark">{text.historyHeading}</h2>
      {counts.length === 0 ? (
        <p className="mt-3 text-lg">{text.noCounts}</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {counts.map((c) => (
            <li key={c.id} className={`rounded-xl border-2 bg-white p-4 ${c.difference === 0 ? "border-sand" : "border-saffron"}`}>
              <p className="text-lg font-semibold">
                {text.row.replace("{date}", plainDate(c.counted_on)).replace("{account}", names.get(c.account_id) ?? "")}
              </p>
              <p className="text-lg">
                {text.counts.replace("{counted}", formatRupees(c.counted)).replace("{book}", formatRupees(c.book_balance))}{" "}
                <strong>{countResult(text, c.difference)}</strong>
              </p>
              {c.note ? <p className="text-lg">{text.noteLabel.replace("{note}", c.note)}</p> : null}
              <p className="text-ink-soft">{text.by.replace("{email}", c.created_by)}</p>
            </li>
          ))}
        </ul>
      )}
    </AccountsScreen>
  );
}
