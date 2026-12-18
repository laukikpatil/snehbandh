import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listAccounts } from "@/lib/accounts/accountsData";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canSeeAccounts } from "@/lib/staff/roles";
import { AccountsScreen, linkClass } from "../AccountsScreen";
import { accountLabel } from "../formText";

export default async function BankStatementsPage({ params }: PageProps<"/[lang]/admin/accounts/bank">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <BankStatements lang={lang} dict={dict.admin} />
    </Suspense>
  );
}

async function BankStatements({ lang, dict }: { lang: string; dict: Dictionary["admin"] }) {
  const me = await requireStaff(lang);
  const text = dict.balances.bank;
  if (!canSeeAccounts(me)) return <AccountsScreen lang={lang} dict={dict} me={me} heading={text.listHeading}>{null}</AccountsScreen>;
  const banks = (await listAccounts()).filter((a) => a.kind === "bank" && a.active);
  return (
    <AccountsScreen lang={lang} dict={dict} me={me} heading={text.listHeading}>
      <p className="mt-3 text-lg">{text.listIntro}</p>
      {banks.length === 0 ? (
        <p className="mt-4 text-lg">{text.noBank}</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {banks.map((a) => (
            <li key={a.id} className="rounded-xl border-2 border-sand bg-white p-4">
              <p className="text-lg font-semibold">{accountLabel(dict, a)}</p>
              <Link
                href={`/${lang}/admin/accounts/bank/${a.id}`}
                aria-label={text.openLabel.replace("{account}", accountLabel(dict, a))}
                className={linkClass}
              >
                {text.open}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </AccountsScreen>
  );
}
