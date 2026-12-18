import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listAccounts, readCashBook, type CashBookLine } from "@/lib/accounts/accountsData";
import { lineKey } from "@/lib/accounts/balanceForms";
import { listStatementLines } from "@/lib/accounts/balancesData";
import { monthEnd } from "@/lib/accounts/handover";
import { statementView, viewWindow } from "@/lib/accounts/statementView";
import { plainDate, todayInIndia } from "@/lib/dates";
import { formatPaise, formatRupees } from "@/lib/money";
import { chosenMonth, monthChoices, monthName, monthOf } from "@/lib/reports/report";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canSeeAccounts } from "@/lib/staff/roles";
import { AccountsForm } from "../../AccountsForm";
import { AccountsScreen, linkClass } from "../../AccountsScreen";
import { ActionButton } from "../../ActionButton";
import {
  pairStatementAgain,
  pairStatementLine,
  setStatementLineAside,
  undoSetAside,
  unpairStatementLine,
  uploadStatement,
} from "../../balanceActions";
import { accountLabel, formText } from "../../formText";

const button =
  "inline-flex min-h-12 items-center rounded-lg bg-leaf px-5 text-lg font-semibold text-white hover:bg-leaf-dark";

export default async function BankStatementPage({ params, searchParams }: PageProps<"/[lang]/admin/accounts/bank/[accountId]">) {
  const { lang, accountId } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <Statement
        lang={lang}
        dict={dict.admin}
        accountId={accountId}
        asked={searchParams.then((s) => (typeof s.month === "string" ? s.month : undefined))}
      />
    </Suspense>
  );
}

async function Statement({
  lang,
  dict,
  accountId,
  asked,
}: {
  lang: string;
  dict: Dictionary["admin"];
  accountId: string;
  asked: Promise<string | undefined>;
}) {
  const me = await requireStaff(lang);
  const text = dict.balances.bank;
  if (!canSeeAccounts(me)) return <AccountsScreen lang={lang} dict={dict} me={me} heading={text.listHeading}>{null}</AccountsScreen>;
  const account = (await listAccounts()).find((a) => a.id === accountId && a.kind === "bank");
  if (!account) notFound();

  const thisMonth = monthOf(todayInIndia(new Date()));
  const month = chosenMonth(await asked, thisMonth);
  const from = `${month}-01`;
  const to = monthEnd(month);
  const window = viewWindow(from, to);
  const [statement, book] = await Promise.all([
    listStatementLines(account.id, window.from, window.to),
    readCashBook(account.id, window.from, window.to),
  ]);
  const view = statementView(statement, book?.lines ?? [], from, to);
  const shownCount = view.paired.length + view.setAside.length + view.unpaired.length;
  const results = dict.accounts.results;
  const what = (b: CashBookLine) => `${text.sources[b.source]}: ${b.party ?? b.description ?? ""}`;
  const amountText = (paise: number) =>
    (paise > 0 ? text.moneyIn : text.moneyOut).replace("{amount}", formatPaise(Math.abs(paise)));
  const lineHeading = (l: { line_date: string; description: string; amount_paise: number }) => (
    <p className="text-lg">
      <strong>{plainDate(l.line_date)}</strong> · {amountText(l.amount_paise)}
      <br />
      <span className="break-words">{l.description}</span>
    </p>
  );

  return (
    <AccountsScreen lang={lang} dict={dict} me={me} heading={text.heading.replace("{account}", accountLabel(dict, account))}>
      <h2 className="mt-6 text-2xl font-bold text-leaf-dark">{text.addHeading}</h2>
      <p className="mt-2 text-lg">{text.addIntro}</p>
      <AccountsForm
        action={uploadStatement.bind(null, lang, account.id)}
        submit={{ label: text.upload, pendingLabel: text.uploading }}
        text={formText(dict)}
        fields={[{ kind: "file", name: "statement", label: text.file, hint: text.fileHint, accept: ".csv,text/csv" }]}
      />

      <form method="get" className="mt-8 flex flex-wrap items-end gap-3">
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
      <p className="mt-3 text-lg font-semibold">
        {text.summary.replace("{paired}", String(view.paired.length + view.setAside.length)).replace("{total}", String(shownCount))}
      </p>

      <h2 className="mt-8 text-2xl font-bold text-leaf-dark">{text.unpairedHeading}</h2>
      {view.unpaired.length === 0 ? (
        <p className="mt-3 text-lg">{text.unpairedNone}</p>
      ) : (
        <>
          <p className="mt-2 text-lg">{text.unpairedIntro}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
            <ActionButton
              action={pairStatementAgain.bind(null, lang, account.id)}
              label={text.pairAgain}
              pendingLabel={text.pairing}
              results={results}
            />
            <Link href={`/${lang}/admin/accounts/money-in`} className={linkClass}>
              {text.recordIn}
            </Link>
            <Link href={`/${lang}/admin/accounts/bills/new`} className={linkClass}>
              {text.recordOut}
            </Link>
          </div>
          <ul className="mt-4 space-y-4">
            {view.unpaired.map(({ line, candidates }) => (
              <li key={line.id} className="rounded-xl border-2 border-saffron bg-white p-4">
                {lineHeading(line)}
                {candidates.length === 0 ? (
                  <p className="mt-2 text-lg">{text.noCandidates}</p>
                ) : (
                  <AccountsForm
                    action={pairStatementLine.bind(null, lang, line.id)}
                    submit={{ label: text.pair, pendingLabel: text.pairing }}
                    text={formText(dict)}
                    fields={[
                      {
                        kind: "select",
                        name: `line-${line.id}`,
                        label: text.pairWith,
                        options: candidates.map((c) => ({
                          value: lineKey(c.source, c.line_id ?? ""),
                          label: text.candidate.replace("{date}", plainDate(c.line_date)).replace("{what}", what(c)),
                        })),
                      },
                    ]}
                  />
                )}
                <AccountsForm
                  action={setStatementLineAside.bind(null, lang, line.id)}
                  submit={{ label: text.setAside, pendingLabel: text.settingAside }}
                  text={formText(dict)}
                  fields={[{ kind: "text", name: `reason-${line.id}`, label: text.setAsideReason, hint: text.setAsideHint }]}
                />
              </li>
            ))}
          </ul>
        </>
      )}

      <h2 className="mt-8 text-2xl font-bold text-leaf-dark">{text.notOnStatementHeading}</h2>
      {view.notOnStatement.length === 0 ? (
        <p className="mt-3 text-lg">{text.notOnStatementNone}</p>
      ) : (
        <>
          <p className="mt-2 text-lg">{text.notOnStatementIntro}</p>
          <ul className="mt-3 space-y-3">
            {view.notOnStatement.map((b) => (
              <li key={lineKey(b.source, b.line_id ?? "")} className="rounded-xl border-2 border-sand bg-white p-4 text-lg">
                <strong>{plainDate(b.line_date)}</strong> ·{" "}
                {(b.amount > 0 ? text.moneyIn : text.moneyOut).replace("{amount}", formatRupees(Math.abs(b.amount)))}
                <br />
                {what(b)}
              </li>
            ))}
          </ul>
        </>
      )}

      <h2 className="mt-8 text-2xl font-bold text-leaf-dark">{text.pairedHeading}</h2>
      {view.paired.length + view.setAside.length === 0 ? (
        <p className="mt-3 text-lg">{text.pairedNone}</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {view.paired.map(({ line, book: b }) => (
            <li key={line.id} className="rounded-xl border-2 border-sand bg-white p-4">
              {lineHeading(line)}
              <p className="mt-1 text-ink-soft">{text.pairedWith.replace("{what}", b ? what(b) : "")}</p>
              <div className="mt-2">
                <ActionButton
                  action={unpairStatementLine.bind(null, lang, line.id)}
                  label={text.unpair}
                  pendingLabel={text.pairing}
                  results={results}
                  variant="secondary"
                />
              </div>
            </li>
          ))}
          {view.setAside.map((line) => (
            <li key={line.id} className="rounded-xl border-2 border-sand bg-white p-4">
              {lineHeading(line)}
              <p className="mt-1 text-ink-soft">{text.setAsideLabel.replace("{reason}", line.set_aside_reason ?? "")}</p>
              <div className="mt-2">
                <ActionButton
                  action={undoSetAside.bind(null, lang, line.id)}
                  label={text.undoSetAside}
                  pendingLabel={text.settingAside}
                  results={results}
                  variant="secondary"
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </AccountsScreen>
  );
}
