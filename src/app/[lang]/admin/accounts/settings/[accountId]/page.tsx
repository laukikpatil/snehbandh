import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { listAccounts } from "@/lib/accounts/accountsData";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canManageStaff } from "@/lib/staff/roles";
import { AccountsForm } from "../../AccountsForm";
import { AccountsScreen, linkClass } from "../../AccountsScreen";
import { saveMoneyAccount } from "../../actions";
import { formText } from "../../formText";
import { accountFields } from "../accountFields";

// Waits inside the staff layout's "Loading…" while the account is read.
export default async function EditAccountPage({ params }: PageProps<"/[lang]/admin/accounts/settings/[accountId]">) {
  const { lang, accountId } = await params;
  if (!isLocale(lang)) notFound();
  const admin = (await getDictionary(lang)).admin;
  const me = await requireStaff(lang);
  const text = admin.accounts.settings;
  const account = canManageStaff(me.role) ? (await listAccounts()).find((a) => a.id === accountId) : undefined;
  return (
    <AccountsScreen
      lang={lang}
      dict={admin}
      me={me}
      heading={account ? text.editAccount.replace("{name}", account.name) : text.heading}
      superAdminOnly
    >
      <p className="mt-2">
        <Link href={`/${lang}/admin/accounts/settings`} className={linkClass}>
          {text.heading}
        </Link>
      </p>
      {account ? (
        <AccountsForm
          action={saveMoneyAccount.bind(null, lang, account.id)}
          start={{
            name: account.name,
            kind: account.kind,
            lastDigits: account.last_digits ?? "",
            openingBalance: String(account.opening_balance),
            openingDate: account.opening_date,
          }}
          submit={{ label: text.saveAccount, pendingLabel: text.saving }}
          text={formText(admin)}
          fields={accountFields(admin, true)}
        />
      ) : (
        <p className="mt-3 text-lg">{admin.accounts.book.notFound}</p>
      )}
    </AccountsScreen>
  );
}
