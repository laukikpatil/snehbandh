import { defaultLocale, isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { listPaidSalaries, readHandover } from "@/lib/accounts/balancesData";
import {
  categoryTotals,
  entriesCsv,
  handoverPeriod,
  photoNames,
  salariesCsv,
  summaryCsv,
} from "@/lib/accounts/handover";
import { todayInIndia } from "@/lib/dates";
import { monthOf } from "@/lib/reports/report";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canSeeAccounts } from "@/lib/staff/roles";

// What goes in the accountant's zip: the spreadsheets, and which bill photos
// to fetch under which names. The browser fetches the photos one by one and
// makes the zip, so no single answer from the server is large.
export async function GET(request: Request, { params }: RouteContext<"/[lang]/admin/accounts/handover/files">) {
  const { lang: asked } = await params;
  const lang = isLocale(asked) ? asked : defaultLocale;
  const me = await requireStaff(lang);
  if (!canSeeAccounts(me)) return new Response(null, { status: 403 });
  const dict = (await getDictionary(lang)).admin.balances.handover;
  const period = handoverPeriod(
    new URL(request.url).searchParams.get("period") ?? undefined,
    monthOf(todayInIndia(new Date())),
  );
  const [lines, salaries] = await Promise.all([readHandover(period.from, period.to), listPaidSalaries(period.from, period.to)]);
  const photos = photoNames(lines);
  // The mark at the start of each spreadsheet tells Excel it is UTF-8.
  const bom = "\uFEFF";
  const files = [
    {
      name: "entries.csv",
      text: bom + entriesCsv(lines, photos, { columns: dict.columns, sources: dict.sources, transfer: dict.transfer, methods: dict.methods }),
    },
    {
      name: "summary.csv",
      text:
        bom +
        summaryCsv(categoryTotals(lines, dict.sources), {
          category: dict.category,
          moneyIn: dict.moneyIn,
          moneyOut: dict.moneyOut,
          total: dict.total,
        }),
    },
    { name: "salaries.csv", text: bom + salariesCsv(salaries, { columns: dict.salaryColumns, methods: dict.methods }) },
  ];
  return Response.json(
    {
      name: `snehabandh-accounts-${period.key}`,
      files,
      photos: [...photos].map(([path, name]) => ({ path, name })),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
