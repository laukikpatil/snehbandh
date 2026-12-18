import { defaultLocale, isLocale } from "@/i18n/config";
import { readBillPhoto } from "@/lib/accounts/billsData";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canSeeAccounts } from "@/lib/staff/roles";

// A bill photo from the private bucket, for accounts staff only (the database
// refuses everyone else too). Never stored by the browser or a proxy.
export async function GET(_request: Request, { params }: RouteContext<"/[lang]/admin/accounts/photo/[name]">) {
  const { lang: asked, name } = await params;
  const me = await requireStaff(isLocale(asked) ? asked : defaultLocale);
  if (!canSeeAccounts(me)) return new Response(null, { status: 403 });
  const photo = await readBillPhoto(name);
  if (!photo) return new Response(null, { status: 404 });
  return new Response(photo, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" } });
}
