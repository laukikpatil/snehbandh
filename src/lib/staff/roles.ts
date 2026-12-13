// Staff roles, as stored in the database (supabase/migrations/*_staff_and_change_log.sql).

export const staffRoles = ["super_admin", "staff"] as const;
export type StaffRole = (typeof staffRoles)[number];

export type StaffMember = {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
  active: boolean;
};

/** Super admins add and remove staff and read the change log. */
export function canManageStaff(role: StaffRole): boolean {
  return role === "super_admin";
}
