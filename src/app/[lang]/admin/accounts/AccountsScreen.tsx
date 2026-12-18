import Link from "next/link";
import type { ReactNode } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import type { Dictionary } from "@/i18n/dictionaries";
import { canManageStaff, canSeeAccounts, type StaffMember } from "@/lib/staff/roles";

export const linkClass = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

/** The staff frame for every accounts screen, refusing anyone without accounts access. */
export function AccountsScreen({
  lang,
  dict,
  me,
  heading,
  back = true,
  superAdminOnly = false,
  children,
}: {
  lang: string;
  dict: Dictionary["admin"];
  me: StaffMember;
  heading: string;
  back?: boolean;
  superAdminOnly?: boolean;
  children: ReactNode;
}) {
  const text = dict.accounts;
  const allowed = superAdminOnly ? canManageStaff(me.role) : canSeeAccounts(me);
  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="accounts">
      {/* Printing (a payslip) shows only the page's own content. */}
      {back ? (
        <p className="print:hidden">
          <Link href={`/${lang}/admin/accounts`} className={linkClass}>
            {text.backToAccounts}
          </Link>
        </p>
      ) : null}
      <h1 className="mt-2 text-3xl font-bold text-leaf-dark print:hidden">{heading}</h1>
      {allowed ? children : <p className="mt-3 text-lg">{superAdminOnly ? text.settings.onlySuperAdmins : text.onlyAccounts}</p>}
    </StaffShell>
  );
}
