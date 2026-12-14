import Link from "next/link";
import type { ReactNode } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import type { Dictionary } from "@/i18n/dictionaries";
import type { StaffMember } from "@/lib/staff/roles";

const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

/** The frame around each Website screen: back link, heading, intro and an optional link to the public page. */
export function WebsiteScreen({
  lang,
  dict,
  me,
  heading,
  intro,
  back = `/${lang}/admin/website`,
  backLabel = dict.website.back,
  publicPage,
  children,
}: {
  lang: string;
  dict: Dictionary["admin"];
  me: StaffMember;
  heading: string;
  intro?: string;
  back?: string;
  backLabel?: string;
  publicPage?: string;
  children: ReactNode;
}) {
  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="website">
      <p>
        <Link href={back} className={link}>
          {backLabel}
        </Link>
      </p>
      <h1 className="mt-2 text-3xl font-bold text-leaf-dark">{heading}</h1>
      {intro ? <p className="mt-3 text-lg">{intro}</p> : null}
      {publicPage ? (
        <p className="mt-1">
          <Link href={`/${lang}${publicPage}`} className={link} target="_blank" rel="noopener">
            {dict.website.viewPage}
          </Link>
        </p>
      ) : null}
      <div className="max-w-2xl">{children}</div>
    </StaffShell>
  );
}
