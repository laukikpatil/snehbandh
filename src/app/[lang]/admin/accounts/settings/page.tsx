import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { directions } from "@/lib/accounts/accountForms";
import { getSettings, listAccounts, listCategories, type MoneyCategory } from "@/lib/accounts/accountsData";
import { plainDate, todayInIndia } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canManageStaff } from "@/lib/staff/roles";
import { AccountsForm } from "../AccountsForm";
import { AccountsScreen, linkClass } from "../AccountsScreen";
import { addMoneyCategory, saveAccountsSettings, saveMoneyAccount } from "../actions";
import { accountLabel, formText } from "../formText";
import { accountFields } from "./accountFields";
import { InUseButton } from "./InUseButton";

export default async function AccountsSettingsPage({ params }: PageProps<"/[lang]/admin/accounts/settings">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <Settings lang={lang} dict={dict.admin} />
    </Suspense>
  );
}

async function Settings({ lang, dict }: { lang: string; dict: Dictionary["admin"] }) {
  const me = await requireStaff(lang);
  const text = dict.accounts.settings;
  if (!canManageStaff(me.role)) {
    return <AccountsScreen lang={lang} dict={dict} me={me} heading={text.heading} superAdminOnly>{null}</AccountsScreen>;
  }
  const [settings, accounts, categories] = await Promise.all([getSettings(), listAccounts(), listCategories()]);
  const inUse = accounts.filter((a) => a.active).map((a) => ({ value: a.id, label: accountLabel(dict, a) }));
  const toggle = (table: "account" | "category", id: string, active: boolean) => (
    <InUseButton
      lang={lang}
      table={table}
      id={id}
      active={!active}
      label={table === "account" ? (active ? text.stopUsing : text.useAgain) : active ? text.hide : text.show}
      savingLabel={text.saving}
      results={dict.accounts.results}
    />
  );
  const categoryList = (list: MoneyCategory[]) => (
    <ul className="mt-2 space-y-2">
      {list.map((c) => (
        <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-sand bg-white p-3">
          <span className={c.active ? "font-semibold" : "text-ink-soft"}>
            {c.name} {c.active ? null : text.hidden}
          </span>
          {toggle("category", c.id, c.active)}
        </li>
      ))}
    </ul>
  );

  return (
    <AccountsScreen lang={lang} dict={dict} me={me} heading={text.heading} superAdminOnly>
      <section aria-labelledby="general-heading" className="mt-6">
        <h2 id="general-heading" className="text-2xl font-bold text-leaf-dark">
          {text.generalHeading}
        </h2>
        <AccountsForm
          action={saveAccountsSettings.bind(null, lang)}
          start={{
            approvalLimit: String(settings?.approval_limit ?? 10000),
            stayCashAccount: settings?.stay_cash_account ?? "",
            stayBankAccount: settings?.stay_bank_account ?? "",
          }}
          submit={{ label: text.saveSettings, pendingLabel: text.saving }}
          text={formText(dict, { saved: text.saved })}
          fields={[
            { kind: "text", name: "approvalLimit", label: text.approvalLimit, hint: text.approvalLimitHint, numeric: true },
            { kind: "select", name: "stayCashAccount", label: text.stayCash, options: inUse },
            { kind: "select", name: "stayBankAccount", label: text.stayBank, options: inUse },
          ]}
        />
      </section>

      <section aria-labelledby="accounts-heading" className="mt-10">
        <h2 id="accounts-heading" className="text-2xl font-bold text-leaf-dark">
          {text.accountsHeading}
        </h2>
        <p className="mt-2 text-lg">{text.accountsHint}</p>
        <ul className="mt-3 space-y-3">
          {accounts.map((a) => (
            <li key={a.id} className="rounded-xl border-2 border-sand bg-white p-4">
              <p className="text-ink-soft">
                {dict.accounts.kinds[a.kind]}
                {a.active ? "" : ` · ${dict.accounts.notInUse}`}
              </p>
              <p className="text-lg font-semibold">{accountLabel(dict, a)}</p>
              <p>{text.openingSummary.replace("{amount}", formatRupees(a.opening_balance)).replace("{date}", plainDate(a.opening_date))}</p>
              <div className="mt-2 flex flex-wrap items-center gap-4">
                <Link href={`/${lang}/admin/accounts/settings/${a.id}`} className={linkClass}>
                  {text.editAccount.replace("{name}", a.name)}
                </Link>
                {toggle("account", a.id, a.active)}
              </div>
            </li>
          ))}
        </ul>
        <h3 className="mt-6 text-xl font-bold">{text.addAccountHeading}</h3>
        <AccountsForm
          action={saveMoneyAccount.bind(null, lang, null)}
          start={{ openingBalance: "0", openingDate: todayInIndia(new Date()) }}
          submit={{ label: text.addAccount, pendingLabel: text.saving }}
          text={formText(dict, { saved: text.saved })}
          fields={accountFields(dict, false)}
        />
      </section>

      <section aria-labelledby="categories-heading" className="mt-10">
        <h2 id="categories-heading" className="text-2xl font-bold text-leaf-dark">
          {text.categoriesHeading}
        </h2>
        <p className="mt-2 text-lg">{text.categoriesHint}</p>
        <div className="mt-3 grid gap-6 md:grid-cols-2">
          <div>
            <h3 className="text-xl font-bold">{text.moneyInHeading}</h3>
            {categoryList(categories.filter((c) => c.direction === "in"))}
          </div>
          <div>
            <h3 className="text-xl font-bold">{text.moneyOutHeading}</h3>
            {categoryList(categories.filter((c) => c.direction === "out"))}
          </div>
        </div>
        <h3 className="mt-6 text-xl font-bold">{text.addCategoryHeading}</h3>
        <AccountsForm
          action={addMoneyCategory.bind(null, lang)}
          submit={{ label: text.addCategory, pendingLabel: text.saving }}
          text={formText(dict, { saved: text.saved })}
          fields={[
            { kind: "text", name: "categoryName", label: text.categoryName },
            { kind: "choice", name: "direction", label: text.direction, options: directions.map((d) => ({ value: d, label: text.directions[d] })) },
          ]}
        />
      </section>
    </AccountsScreen>
  );
}
