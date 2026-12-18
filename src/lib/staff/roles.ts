// Staff roles, as stored in the database (supabase/migrations/*_staff_and_change_log.sql).

export const staffRoles = ["super_admin", "staff"] as const;
export type StaffRole = (typeof staffRoles)[number];

export type StaffMember = {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
  active: boolean;
  /** Care staff see residents' health notes. */
  care: boolean;
  /** Accounts staff see and record the accounts (money in and out). */
  accounts: boolean;
};

/** Super admins add and remove staff and read the change log. */
export function canManageStaff(role: StaffRole): boolean {
  return role === "super_admin";
}

/** Super admins and care staff see residents' health notes. */
export function canSeeHealthNotes(staff: Pick<StaffMember, "role" | "care">): boolean {
  return staff.role === "super_admin" || staff.care;
}

/** Super admins and accounts staff see and record the accounts. */
export function canSeeAccounts(staff: Pick<StaffMember, "role" | "accounts">): boolean {
  return staff.role === "super_admin" || staff.accounts;
}
