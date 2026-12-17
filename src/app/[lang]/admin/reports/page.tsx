import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { todayInIndia } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { chosenMonth, monthChoices, monthName, monthOf, summarise, type MonthSummary } from "@/lib/reports/report";
import { readReport } from "@/lib/reports/reportData";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canManageStaff } from "@/lib/staff/roles";
import { ReportChart } from "./ReportChart";

const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

export default async function ReportsPage({ params, searchParams }: PageProps<"/[lang]/admin/reports">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <ReportsScreen lang={lang} dict={dict.admin} searchParams={searchParams} />
    </Suspense>
  );
}

async function ReportsScreen({
  lang,
  dict,
  searchParams,
}: {
  lang: string;
  dict: Dictionary["admin"];
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await requireStaff(lang);
  const text = dict.reports;
  const heading = <h1 className="text-3xl font-bold text-leaf-dark">{text.heading}</h1>;
  if (!canManageStaff(me.role)) {
    return (
      <StaffShell lang={lang} dict={dict} staff={me} current="reports">
        {heading}
        <p className="mt-3 text-lg">{text.onlySuperAdmins}</p>
      </StaffShell>
    );
  }
  const thisMonth = monthOf(todayInIndia(new Date()));
  const asked = (await searchParams).month;
  const month = chosenMonth(typeof asked === "string" ? asked : undefined, thisMonth);
  const result = await readReport(month);
  if (!result.ok) {
    return (
      <StaffShell lang={lang} dict={dict} staff={me} current="reports">
        {heading}
        <p className="mt-3 text-lg">{text.onlySuperAdmins}</p>
      </StaffShell>
    );
  }
  const months = result.report.months.map(summarise);
  const m = months[months.length - 1];
  const shortMonth = (value: string) =>
    new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" }).format(new Date(`${value}-01T00:00:00Z`));
  const percentText = (p: number | null) => (p === null ? text.notApplicable : text.percent.replace("{n}", String(p)));
  const nothingYet = months.every((x) => x.nightsBooked === 0 && x.moneyTotal === 0 && x.enquiries === 0 && x.visits === 0);
  const name = monthName(month);

  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="reports">
      {heading}
      <p className="mt-3 text-lg">{text.intro}</p>

      <form method="get" className="mt-6 flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="block text-lg font-semibold">{text.month}</span>
          <select
            name="month"
            defaultValue={month}
            className="mt-1 min-h-12 rounded-lg border-2 border-ink-soft bg-white px-3 text-lg"
          >
            {monthChoices(thisMonth).map((choice) => (
              <option key={choice} value={choice}>
                {monthName(choice)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="inline-flex min-h-12 items-center rounded-lg bg-leaf px-5 text-lg font-semibold text-white hover:bg-leaf-dark"
        >
          {text.show}
        </button>
      </form>

      <h2 className="mt-8 text-2xl font-bold text-leaf-dark">{text.monthHeading.replace("{month}", name)}</h2>
      {month === thisMonth ? <p className="mt-2 text-ink-soft">{text.soFar}</p> : null}
      {nothingYet ? <p className="mt-3 rounded-xl border-2 border-sand bg-white p-4">{text.empty}</p> : null}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Section id="beds" heading={text.beds.heading}>
          <Figure label={text.beds.used} value={percentText(m.bedsUsedPercent)} big />
          <Figure label={text.beds.booked} value={text.beds.nightsOf.replace("{booked}", String(m.nightsBooked)).replace("{available}", String(m.nights_available))} />
          <Figure label={text.beds.short} value={String(m.nights_short)} />
          <Figure label={text.beds.long} value={String(m.nights_long)} />
        </Section>
        <Section id="money" heading={text.money.heading}>
          <Figure label={text.money.total} value={formatRupees(m.moneyTotal)} big />
          <Figure label={text.money.cash} value={formatRupees(m.money_cash)} />
          <Figure label={text.money.upi} value={formatRupees(m.money_upi)} />
          <Figure label={text.money.bank} value={formatRupees(m.money_bank)} />
          <Figure label={text.money.online} value={formatRupees(m.money_online)} />
        </Section>
        <Section id="enquiries" heading={text.enquiries.heading}>
          <Figure label={text.enquiries.received} value={String(m.enquiries)} big />
          <Figure
            label={text.enquiries.booked}
            value={text.enquiries.bookedOf.replace("{n}", String(m.enquiries_booked)).replace("{percent}", percentText(m.bookedPercent))}
          />
          <Figure label={text.enquiries.visits} value={String(m.visits)} />
        </Section>
        <Section id="volunteers" heading={text.volunteers.heading}>
          <Figure label={text.volunteers.new} value={String(m.volunteers_new)} big />
          <Figure label={text.volunteers.active} value={String(result.report.active_volunteers)} />
          <Figure label={text.volunteers.events} value={String(m.events_held)} />
        </Section>
      </div>
      <p className="mt-3 text-ink-soft">{text.enquiriesNote}</p>

      <section aria-labelledby="year-heading" className="mt-10">
        <h2 id="year-heading" className="text-2xl font-bold text-leaf-dark">
          {text.yearHeading}
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          <ReportChart
            heading={text.beds.used}
            months={months}
            value={(x) => x.bedsUsedPercent}
            label={(x) => percentText(x.bedsUsedPercent)}
            shortMonth={shortMonth}
            selected={month}
            max={100}
          />
          <ReportChart
            heading={text.money.total}
            months={months}
            value={(x) => x.moneyTotal}
            label={(x) => formatRupees(x.moneyTotal)}
            shortMonth={shortMonth}
            selected={month}
            max={Math.max(...months.map((x) => x.moneyTotal))}
          />
        </div>
        <YearTable text={text} months={months} percentText={percentText} />
        <p className="mt-4">
          <a href={`/${lang}/admin/reports/download?month=${month}`} className={link} download>
            {text.download}
          </a>
        </p>
        <p className="text-ink-soft">{text.downloadHint}</p>
        <p className="mt-6 text-ink-soft">{text.howCounted}</p>
        <p>
          <Link href={`/${lang}/admin/help#reports`} className={link}>
            {text.helpLink}
          </Link>
        </p>
      </section>
    </StaffShell>
  );
}

function Section({ id, heading, children }: { id: string; heading: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`${id}-heading`} className="rounded-xl border-2 border-sand bg-white p-4">
      <h3 id={`${id}-heading`} className="text-xl font-bold text-leaf-dark">
        {heading}
      </h3>
      <dl className="mt-2 space-y-2">{children}</dl>
    </section>
  );
}

function Figure({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
      <dt>{label}</dt>
      <dd className={big ? "text-2xl font-bold" : "font-semibold"}>{value}</dd>
    </div>
  );
}

function YearTable({
  text,
  months,
  percentText,
}: {
  text: Dictionary["admin"]["reports"];
  months: MonthSummary[];
  percentText: (p: number | null) => string;
}) {
  const cell = "border-b border-sand px-3 py-2 text-right";
  return (
    <div className="mt-4 overflow-x-auto rounded-xl border-2 border-sand bg-white" tabIndex={0} role="region" aria-label={text.tableLabel}>
      <table className="w-full min-w-[36rem] border-collapse">
        <caption className="sr-only">{text.tableLabel}</caption>
        <thead>
          <tr>
            <th scope="col" className="border-b-2 border-sand px-3 py-2 text-left">{text.table.month}</th>
            <th scope="col" className="border-b-2 border-sand px-3 py-2 text-right">{text.table.bedsUsed}</th>
            <th scope="col" className="border-b-2 border-sand px-3 py-2 text-right">{text.table.money}</th>
            <th scope="col" className="border-b-2 border-sand px-3 py-2 text-right">{text.table.enquiries}</th>
            <th scope="col" className="border-b-2 border-sand px-3 py-2 text-right">{text.table.booked}</th>
            <th scope="col" className="border-b-2 border-sand px-3 py-2 text-right">{text.table.volunteers}</th>
          </tr>
        </thead>
        <tbody>
          {[...months].reverse().map((m) => (
            <tr key={m.month}>
              <th scope="row" className="border-b border-sand px-3 py-2 text-left font-semibold">{monthName(m.month)}</th>
              <td className={cell}>{percentText(m.bedsUsedPercent)}</td>
              <td className={cell}>{formatRupees(m.moneyTotal)}</td>
              <td className={cell}>{m.enquiries}</td>
              <td className={cell}>{m.enquiries_booked}</td>
              <td className={cell}>{m.volunteers_new}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
