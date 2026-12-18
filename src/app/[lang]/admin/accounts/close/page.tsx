import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listAccounts } from "@/lib/accounts/accountsData";
import { accountsWithStatement, countUnpaired, getClosedUntil, listCashCounts } from "@/lib/accounts/balancesData";
import { listWaitingPayments } from "@/lib/accounts/billsData";
import { monthEnd } from "@/lib/accounts/handover";
import { listWaitingStaffPayments } from "@/lib/accounts/salariesData";
import { plainDate, todayInIndia } from "@/lib/dates";
import { addMonths, monthName, monthOf } from "@/lib/reports/report";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canManageStaff, canSeeAccounts } from "@/lib/staff/roles";
import { AccountsForm } from "../AccountsForm";
import { AccountsScreen, linkClass } from "../AccountsScreen";
import { closeMonth } from "../balanceActions";
import { accountLabel, countResult, formText } from "../formText";

export default async function CloseMonthPage({ params }: PageProps<"/[lang]/admin/accounts/close">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <CloseMonth lang={lang} dict={dict.admin} />
    </Suspense>
  );
}

async function CloseMonth({ lang, dict }: { lang: string; dict: Dictionary["admin"] }) {
  const me = await requireStaff(lang);
  const text = dict.balances.close;
  if (!canSeeAccounts(me)) return <AccountsScreen lang={lang} dict={dict} me={me} heading={text.heading}>{null}</AccountsScreen>;
  const thisMonth = monthOf(todayInIndia(new Date()));
  const [accounts, closedUntil] = await Promise.all([listAccounts(), getClosedUntil()]);
  const firstMonth = accounts.map((a) => monthOf(a.opening_date)).sort()[0] ?? thisMonth;
  const month = closedUntil ? addMonths(monthOf(closedUntil), 1) : firstMonth;
  const from = `${month}-01`;
  const to = monthEnd(month);
  const name = monthName(month);
  const canClose = month < thisMonth;

  const [waiting, staffWaiting, unpaired, withStatement, counts] = await Promise.all([
    listWaitingPayments(),
    listWaitingStaffPayments(),
    countUnpaired(to),
    accountsWithStatement(from, to),
    listCashCounts(200),
  ]);
  const waitingCount =
    waiting.filter((p) => p.paid_on <= to).length +
    staffWaiting.salaries.filter((s) => s.paid_on <= to).length +
    staffWaiting.advances.filter((a) => a.given_on <= to).length;
  const banks = accounts.filter((a) => a.kind === "bank" && a.active);
  const boxes = accounts.filter((a) => a.kind === "cash" && a.active);
  const checks: { text: string; ok: boolean }[] = [
    waitingCount === 0
      ? { text: text.waitingNone, ok: true }
      : { text: text.waiting.replace("{count}", String(waitingCount)).replace("{month}", name), ok: false },
    ...banks.map((a) => {
      const label = accountLabel(dict, a);
      const left = unpaired.get(a.id) ?? 0;
      if (left > 0) {
        return {
          text: text.unpaired.replace("{account}", label).replace("{count}", String(left)).replace("{month}", name),
          ok: false,
        };
      }
      if (!withStatement.has(a.id)) return { text: text.noStatement.replace("{account}", label).replace("{month}", name), ok: false };
      return { text: text.bankDone.replace("{account}", label), ok: true };
    }),
    ...boxes.map((a) => {
      const label = accountLabel(dict, a);
      const count = counts.find((c) => c.account_id === a.id && c.counted_on >= from && c.counted_on <= to);
      return count
        ? {
            text: text.counted
              .replace("{account}", label)
              .replace("{date}", plainDate(count.counted_on))
              .replace("{result}", countResult(dict.balances.cashCount, count.difference)),
            ok: count.difference === 0,
          }
        : { text: text.notCounted.replace("{account}", label).replace("{month}", name), ok: false };
    }),
  ];

  return (
    <AccountsScreen lang={lang} dict={dict} me={me} heading={text.heading}>
      <p className="mt-3 text-lg">{text.intro}</p>
      <p className="mt-3 text-lg font-semibold">
        {closedUntil ? text.closedUntil.replace("{month}", monthName(monthOf(closedUntil))) : text.noneClosed}
      </p>

      <h2 className="mt-8 text-2xl font-bold text-leaf-dark">{text.nextHeading.replace("{month}", name)}</h2>
      {!canClose ? (
        <p className="mt-3 text-lg">{text.notYet.replace("{month}", name).replace("{date}", plainDate(`${addMonths(month, 1)}-01`))}</p>
      ) : (
        <>
          <h3 className="mt-4 text-xl font-bold">{text.checksHeading}</h3>
          <ul className="mt-2 space-y-2">
            {checks.map((c) => (
              <li key={c.text} className={`rounded-xl border-2 bg-white p-3 text-lg ${c.ok ? "border-sand" : "border-saffron"}`}>
                {c.text}
              </li>
            ))}
            <li className="rounded-xl border-2 border-sand bg-white p-3 text-lg">
              <Link href={`/${lang}/admin/accounts/handover?period=${month}`} className={linkClass}>
                {text.handover.replace("{month}", name)}
              </Link>
            </li>
          </ul>
          {canManageStaff(me.role) ? (
            <AccountsForm
              action={closeMonth.bind(null, lang, to)}
              submit={{ label: text.close.replace("{month}", name), pendingLabel: text.closing }}
              text={formText(dict, { saved: text.closed })}
              fields={[
                {
                  kind: "ticks",
                  name: "confirm",
                  label: text.close.replace("{month}", name),
                  options: [{ value: "yes", label: text.confirm.replace("{month}", name) }],
                },
              ]}
            />
          ) : (
            <p className="mt-4 text-lg">{text.onlySuperAdmins}</p>
          )}
        </>
      )}
    </AccountsScreen>
  );
}
