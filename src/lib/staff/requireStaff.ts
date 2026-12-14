import "server-only";
import { redirect } from "next/navigation";
import { getSignInState } from "./currentStaff";
import type { StaffMember } from "./roles";

/** The signed-in staff member, or a trip to the sign-in page. */
export async function requireStaff(lang: string): Promise<StaffMember> {
  const state = await getSignInState();
  if (state.kind === "signed-out") redirect(`/${lang}/admin/sign-in`);
  if (state.kind === "not-staff") redirect(`/${lang}/admin/sign-in?problem=notStaff`);
  return state.staff;
}
