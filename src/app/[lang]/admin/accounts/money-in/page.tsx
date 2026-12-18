import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { incomeMethods } from "@/lib/accounts/accountForms";
import { listAccounts, listCategories } from "@/lib/accounts/accountsData";
import { todayInIndia } from "@/lib/dates";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canSeeAccounts } from "@/lib/staff/roles";
import { AccountsForm } from "../AccountsForm";
import { AccountsScreen } from "../AccountsScreen";
import { saveIncome } from "../actions";
import { accountLabel, formText } from "../formText";

export default async function MoneyInPage({ params }: PageProps<"/[lang]/admin/accounts/money-in">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <MoneyIn lang={lang} dict={dict.admin} />
    </Suspense>
  );
}

async function MoneyIn({ lang, dict }: { lang: string; dict: Dictionary["admin"] }) {
  const me = await requireStaff(lang);
  const text = dict.accounts.form;
  const heading = text.incomeHeading;
  if (!canSeeAccounts(me)) return <AccountsScreen lang={lang} dict={dict} me={me} heading={heading}>{null}</AccountsScreen>;
  const today = todayInIndia(new Date());
  const [accounts, categories] = await Promise.all([listAccounts(), listCategories()]);
  return (
    <AccountsScreen lang={lang} dict={dict} me={me} heading={heading}>
      <p className="mt-3 text-lg">{text.incomeIntro}</p>
      <AccountsForm
        action={saveIncome.bind(null, lang)}
        start={{ date: today }}
        submit={{ label: text.save, pendingLabel: text.saving }}
        text={formText(dict, { checkFirst: text.checkFirst })}
        fields={[
          { kind: "text", name: "date", label: text.date, type: "date", max: today },
          {
            kind: "select",
            name: "account",
            label: text.account,
            options: accounts.filter((a) => a.active).map((a) => ({ value: a.id, label: accountLabel(dict, a) })),
          },
          {
            kind: "select",
            name: "category",
            label: text.category,
            options: categories.filter((c) => c.active && c.direction === "in").map((c) => ({ value: c.id, label: c.name })),
          },
          { kind: "text", name: "amount", label: text.amount, hint: text.amountHint, numeric: true },
          { kind: "choice", name: "method", label: text.method, options: incomeMethods.map((m) => ({ value: m, label: text.methods[m] })) },
          { kind: "text", name: "party", label: text.party, hint: text.partyHint, optional: true },
          { kind: "text", name: "description", label: text.description, hint: text.descriptionHint },
          { kind: "text", name: "reference", label: text.reference, hint: text.referenceHint, optional: true },
        ]}
      />
    </AccountsScreen>
  );
}
