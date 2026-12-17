import "server-only";
import { organisation } from "@/content/organisation";
import { createStaffClient } from "@/lib/supabase/server";
import { reportSchema, type Report } from "./report";

// Reads the monthly report as the signed-in staff member. The database
// refuses anyone who is not a super admin.

export type ReportResult = { ok: true; report: Report } | { ok: false; reason: "notAllowed" };

/** The 12 months ending with `month` (YYYY-MM). */
export async function readReport(month: string): Promise<ReportResult> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase.rpc("monthly_report", {
    p_facility: organisation.facilityId,
    p_month: `${month}-01`,
  });
  if (error?.code === "42501") return { ok: false, reason: "notAllowed" };
  if (error) throw new Error(`Could not read the report (${error.code})`);
  return { ok: true, report: reportSchema.parse(data) };
}
