import type { MonthSummary } from "@/lib/reports/report";

type Props = {
  heading: string;
  months: MonthSummary[];
  /** The bar's value; null draws no bar. */
  value: (m: MonthSummary) => number | null;
  /** The value written in words, for the tooltip. */
  label: (m: MonthSummary) => string;
  shortMonth: (month: string) => string;
  selected: string;
  /** The top of the scale; at least 1. */
  max: number;
};

/**
 * A small bar chart of one measure over 12 months. The same numbers are in
 * the table below it, so the chart itself is hidden from screen readers.
 */
export function ReportChart({ heading, months, value, label, shortMonth, selected, max }: Props) {
  const top = Math.max(max, 1);
  return (
    <figure className="mt-4 rounded-xl border-2 border-sand bg-white p-4">
      <figcaption className="text-lg font-semibold">{heading}</figcaption>
      <div aria-hidden="true" className="mt-3 flex h-40 items-end gap-[2px] border-b border-ink-soft/40">
        {months.map((m) => {
          const v = value(m);
          const height = v === null ? 0 : Math.max((v / top) * 100, v > 0 ? 2 : 0);
          return (
            <div key={m.month} title={`${shortMonth(m.month)}: ${label(m)}`} className="group flex h-full flex-1 items-end">
              <div
                className={`w-full rounded-t ${m.month === selected ? "bg-leaf-dark" : "bg-leaf/70"} group-hover:bg-leaf-dark`}
                style={{ height: `${height}%` }}
              />
            </div>
          );
        })}
      </div>
      <div aria-hidden="true" className="mt-1 flex gap-[2px] text-sm text-ink-soft">
        {months.map((m, i) => (
          <span key={m.month} className="flex-1 text-center">
            {i % 3 === 2 || m.month === selected ? shortMonth(m.month) : ""}
          </span>
        ))}
      </div>
    </figure>
  );
}
