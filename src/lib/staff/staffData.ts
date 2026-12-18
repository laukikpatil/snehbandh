import "server-only";
import { z } from "zod";
import { createStaffClient } from "@/lib/supabase/server";
import { changeLogRowSchema, type ChangeLogRow } from "./changeLog";
import { staffRowSchema } from "./currentStaff";
import type { StaffMember, StaffRole } from "./roles";
import type { NewStaff } from "./staffForm";

// Reading and changing the staff list as the signed-in person. The database
// refuses anything their role does not allow.

export type SaveResult = "saved" | "duplicate" | "lastSuperAdmin" | "notAllowed" | "failed";

function saveResult(error: { code?: string; hint?: string | null } | null): SaveResult {
  if (!error) return "saved";
  if (error.code === "23505") return "duplicate";
  if (error.hint === "last_super_admin") return "lastSuperAdmin";
  if (error.code === "42501") return "notAllowed";
  return "failed";
}

export async function listStaff(): Promise<StaffMember[]> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("staff")
    .select("id, email, name, role, active, care, accounts")
    .order("active", { ascending: false })
    .order("name");
  if (error) throw new Error(`Could not read the staff list (${error.code})`);
  return z.array(staffRowSchema).parse(data);
}

export async function addStaff(staff: NewStaff): Promise<SaveResult> {
  const supabase = await createStaffClient();
  const { error } = await supabase.from("staff").insert(staff);
  return saveResult(error);
}

export async function updateStaff(
  id: string,
  change: { role: StaffRole } | { active: boolean } | { care: boolean } | { accounts: boolean },
): Promise<SaveResult> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase.from("staff").update(change).eq("id", id).select("id");
  if (!error && (data ?? []).length === 0) return "notAllowed";
  return saveResult(error);
}

export async function listChanges(limit = 100): Promise<ChangeLogRow[]> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("change_log")
    .select("id, changed_at, changed_by, action, table_name, record_id, details")
    .order("changed_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Could not read the change log (${error.code})`);
  return z.array(changeLogRowSchema).parse(data);
}
