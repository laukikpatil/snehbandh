"use server";

import { refresh } from "next/cache";
import { readForm } from "@/lib/forms/runForm";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canManageStaff } from "@/lib/staff/roles";
import { addStaff, updateStaff, type SaveResult } from "@/lib/staff/staffData";
import { parseNewStaff } from "@/lib/staff/staffForm";

export type AddStaffState = {
  status: "idle" | "invalid" | "saved" | "problem";
  errors: Partial<Record<string, string>>;
  values: Record<string, string>;
  attempt: number;
  result?: Exclude<SaveResult, "saved">;
  addedName?: string;
};

export type RowChangeState = { attempt: number; result?: Exclude<SaveResult, "saved"> };

export async function addStaffMember(
  lang: string,
  previous: AddStaffState,
  formData: FormData,
): Promise<AddStaffState> {
  const me = await requireStaff(lang);
  const values = readForm(formData, ["name", "email", "role"]);
  const attempt = previous.attempt + 1;
  if (!canManageStaff(me.role)) return { status: "problem", errors: {}, values, attempt, result: "notAllowed" };

  const parsed = parseNewStaff(values);
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values, attempt };
  const result = await addStaff(parsed.staff);
  if (result !== "saved") return { status: "problem", errors: {}, values, attempt, result };
  refresh();
  return { status: "saved", errors: {}, values: {}, attempt, addedName: parsed.staff.name };
}

const changes = {
  makeSuperAdmin: { role: "super_admin" },
  makeStaff: { role: "staff" },
  removeAccess: { active: false },
  giveAccessBack: { active: true },
  makeCare: { care: true },
  removeCare: { care: false },
  makeAccounts: { accounts: true },
  removeAccounts: { accounts: false },
} as const;

export type StaffChange = keyof typeof changes;

export async function changeStaffMember(
  lang: string,
  id: string,
  change: StaffChange,
  previous: RowChangeState,
): Promise<RowChangeState> {
  const me = await requireStaff(lang);
  const attempt = previous.attempt + 1;
  if (!canManageStaff(me.role)) return { attempt, result: "notAllowed" };
  const result = await updateStaff(id, changes[change]);
  if (result !== "saved") return { attempt, result };
  refresh();
  return { attempt };
}
