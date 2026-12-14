import Link from "next/link";
import type { ReactNode } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import type { Dictionary } from "@/i18n/dictionaries";
import type { StaffMember } from "@/lib/staff/roles";
import { canManageStaff } from "@/lib/staff/roles";

/** The frame around the add and change forms: heading, back link, and the super-admin check. */
export function RoomsFormScreen({
  lang,
  dict,
  me,
  heading,
  found = true,
  children,
}: {
  lang: string;
  dict: Dictionary["admin"];
  me: StaffMember;
  heading: string;
  found?: boolean;
  children: ReactNode;
}) {
  const text = dict.rooms;
  let body: ReactNode = children;
  if (!canManageStaff(me.role)) body = <p className="mt-3 text-lg">{text.onlySuperAdmins}</p>;
  else if (!found) body = <p className="mt-3 text-lg">{text.notFound}</p>;
  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="rooms">
      <p>
        <Link
          href={`/${lang}/admin/rooms`}
          className="inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4"
        >
          {text.back}
        </Link>
      </p>
      <h1 className="mt-2 text-3xl font-bold text-leaf-dark">{heading}</h1>
      <div className="max-w-2xl">{body}</div>
    </StaffShell>
  );
}
