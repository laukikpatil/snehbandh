import { getDictionary } from "@/i18n/dictionaries";
import { defaultLocale, isLocale } from "@/i18n/config";
import { todayInIndia } from "@/lib/dates";
import { chosenMonth, monthOf, reportCsv } from "@/lib/reports/report";
import { readReport } from "@/lib/reports/reportData";
import { requireStaff } from "@/lib/staff/requireStaff";

// The report as a spreadsheet file (opens in Excel or Google Sheets).
// Only super admins get it; the database refuses everyone else.
export async function GET(request: Request, { params }: RouteContext<"/[lang]/admin/reports/download">) {
  const { lang: asked } = await params;
  const lang = isLocale(asked) ? asked : defaultLocale;
  await requireStaff(lang);
  const dict = await getDictionary(lang);
  const thisMonth = monthOf(todayInIndia(new Date()));
  const month = chosenMonth(new URL(request.url).searchParams.get("month") ?? undefined, thisMonth);
  const result = await readReport(month);
  if (!result.ok) return new Response(dict.admin.reports.onlySuperAdmins, { status: 403 });
  // The mark at the start tells Excel the file is UTF-8.
  const body = "\uFEFF" + reportCsv(result.report, dict.admin.reports.columns);
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="snehabandh-report-${month}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
