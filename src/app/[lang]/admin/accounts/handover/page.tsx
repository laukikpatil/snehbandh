import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listAccounts, readBalances } from "@/lib/accounts/accountsData";
import { readHandover } from "@/lib/accounts/balancesData";
import { categoryTotals, handoverPeriod, periodChoices, photoNames } from "@/lib/accounts/handover";
import { plainDate, todayInIndia } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { monthName, monthOf } from "@/lib/reports/report";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canSeeAccounts } from "@/lib/staff/roles";
import { AccountsScreen } from "../AccountsScreen";
import { accountLabel } from "../formText";
import { HandoverDownload } from "./HandoverDownload";

const button =
  "inline-flex min-h-12 items-center rounded-lg bg-leaf px-5 text-lg font-semibold text-white hover:bg-leaf-dark";

export default async function HandoverPage({ params, searchParams }: PageProps<"/[lang]/admin/accounts/handover">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <Handover lang={lang} dict={dict.admin} asked={searchParams.then((s) => (typeof s.period === "string" ? s.period : undefined))} />
    </Suspense>
  );
}

async function Handover({ lang, dict, asked }: { lang: string; dict: Dictionary["admin"]; asked: Promise<string | undefined> }) {
  const me = await requireStaff(lang);
  const text = dict.balances.handover;
  if (!canSeeAccounts(me)) return <AccountsScreen lang={lang} dict={dict} me={me} heading={text.heading}>{null}</AccountsScreen>;
  const thisMonth = monthOf(todayInIndia(new Date()));
  const period = handoverPeriod(await asked, thisMonth);
  const [lines, accounts, balances] = await Promise.all([
    readHandover(period.from, period.to),
    listAccounts(),
    readBalances(period.to),
  ]);
  const totals = categoryTotals(lines, text.sources);
  const sumIn = totals.reduce((n, t) => n + t.moneyIn, 0);
  const sumOut = totals.reduce((n, t) => n + t.moneyOut, 0);
  const photos = photoNames(lines).size;
  const label = (choice: string) =>
    choice.startsWith("fy")
      ? text.year.replace("{from}", choice.slice(2)).replace("{to}", String(Number(choice.slice(2)) + 1))
      : monthName(choice);
  const shownAccounts = accounts.filter((a) => a.active || (balances.get(a.id) ?? 0) !== 0);
  const cell = "border-b border-sand p-2";

  return (
    <AccountsScreen lang={lang} dict={dict} me={me} heading={text.heading}>
      <p className="mt-3 text-lg">{text.intro}</p>
      <form method="get" className="mt-4 flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="block text-lg font-semibold">{text.period}</span>
          <select name="period" defaultValue={period.key} className="mt-1 min-h-12 rounded-lg border-2 border-ink-soft bg-white px-3 text-lg">
            {periodChoices(thisMonth).map((choice) => (
              <option key={choice} value={choice}>
                {label(choice)}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={button}>
          {text.show}
        </button>
      </form>

      <h2 className="mt-8 text-2xl font-bold text-leaf-dark">{label(period.key)}</h2>
      <HandoverDownload
        lang={lang}
        period={period.key}
        text={{ download: text.download, preparing: text.preparing, downloaded: text.downloaded, failed: text.failed, missingPhotos: text.missingPhotos }}
      />
      <p className="mt-2 text-lg">{text.contents}</p>
      <p className="mt-2 text-lg">{text.photos.replace("{count}", String(photos))}</p>

      <h2 className="mt-8 text-2xl font-bold text-leaf-dark">{text.summaryHeading}</h2>
      {totals.length === 0 ? (
        <p className="mt-3 text-lg">{text.noLines}</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse bg-white text-left text-lg">
            <thead>
              <tr>
                <th scope="col" className={cell}>{text.category}</th>
                <th scope="col" className={`${cell} text-right`}>{text.moneyIn}</th>
                <th scope="col" className={`${cell} text-right`}>{text.moneyOut}</th>
              </tr>
            </thead>
            <tbody>
              {totals.map((t) => (
                <tr key={t.name}>
                  <th scope="row" className={`${cell} font-normal`}>{t.name}</th>
                  <td className={`${cell} text-right`}>{t.moneyIn ? formatRupees(t.moneyIn) : ""}</td>
                  <td className={`${cell} text-right`}>{t.moneyOut ? formatRupees(t.moneyOut) : ""}</td>
                </tr>
              ))}
              <tr className="font-bold">
                <th scope="row" className={cell}>{text.total}</th>
                <td className={`${cell} text-right`}>{formatRupees(sumIn)}</td>
                <td className={`${cell} text-right`}>{formatRupees(sumOut)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <h2 className="mt-8 text-2xl font-bold text-leaf-dark">{text.balancesHeading.replace("{date}", plainDate(period.to))}</h2>
      <ul className="mt-3 space-y-2">
        {shownAccounts.map((a) => (
          <li key={a.id} className="flex flex-wrap justify-between gap-2 rounded-xl border-2 border-sand bg-white p-3 text-lg">
            <span>{accountLabel(dict, a)}</span>
            <strong>{formatRupees(balances.get(a.id) ?? 0)}</strong>
          </li>
        ))}
      </ul>
    </AccountsScreen>
  );
}
