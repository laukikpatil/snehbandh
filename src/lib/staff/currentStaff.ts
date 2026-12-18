import "server-only";
import { z } from "zod";
import { createStaffClient } from "@/lib/supabase/server";
import { staffRoles, type StaffMember } from "./roles";

export const staffRowSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  role: z.enum(staffRoles),
  active: z.boolean(),
  care: z.boolean(),
  accounts: z.boolean(),
});

export type SignInState =
  | { kind: "signed-out" }
  | { kind: "not-staff"; email: string }
  | { kind: "staff"; staff: StaffMember };

/**
 * Who is using the staff screens. The sign-in is checked with Supabase on
 * every call (never trusted from the cookie alone), then matched against the
 * active staff list.
 */
export async function getSignInState(): Promise<SignInState> {
  const supabase = await createStaffClient();
  const { data } = await supabase.auth.getClaims();
  const email = typeof data?.claims.email === "string" ? data.claims.email.toLowerCase() : "";
  if (!email) return { kind: "signed-out" };

  const { data: row, error } = await supabase
    .from("staff")
    .select("id, email, name, role, active, care, accounts")
    .eq("email", email)
    .eq("active", true)
    .maybeSingle();
  if (error) throw new Error(`Could not read the staff list (${error.code})`);
  if (!row) return { kind: "not-staff", email };
  return { kind: "staff", staff: staffRowSchema.parse(row) };
}
