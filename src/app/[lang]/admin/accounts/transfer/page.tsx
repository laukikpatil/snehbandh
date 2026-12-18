import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listAccounts } from "@/lib/accounts/accountsData";
import { todayInIndia } from "@/lib/dates";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canSeeAccounts } from "@/lib/staff/roles";
import { AccountsForm } from "../AccountsForm";
import { AccountsScreen } from "../AccountsScreen";
import { saveTransfer } from "../actions";
import { accountLabel, formText } from "../formText";

export default async function TransferPage({ params }: PageProps<"/[lang]/admin/accounts/transfer">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <Transfer lang={lang} dict={dict.admin} />
    </Suspense>
  );
}

async function Transfer({ lang, dict }: { lang: string; dict: Dictionary["admin"] }) {
  const me = await requireStaff(lang);
  const text = dict.accounts.form;
  const heading = text.transferHeading;
  if (!canSeeAccounts(me)) return <AccountsScreen lang={lang} dict={dict} me={me} heading={heading}>{null}</AccountsScreen>;
  const today = todayInIndia(new Date());
  const options = (await listAccounts()).filter((a) => a.active).map((a) => ({ value: a.id, label: accountLabel(dict, a) }));
  return (
    <AccountsScreen lang={lang} dict={dict} me={me} heading={heading}>
      <p className="mt-3 text-lg">{text.transferIntro}</p>
      <AccountsForm
        action={saveTransfer.bind(null, lang)}
        start={{ date: today }}
        submit={{ label: text.save, pendingLabel: text.saving }}
        text={formText(dict, { checkFirst: text.checkFirst })}
        fields={[
          { kind: "text", name: "date", label: text.date, type: "date", max: today },
          { kind: "select", name: "from", label: text.from, options },
          { kind: "select", name: "to", label: text.to, options },
          { kind: "text", name: "amount", label: text.amount, hint: text.amountHint, numeric: true },
          { kind: "text", name: "description", label: text.transferDescription, hint: text.transferDescriptionHint },
          { kind: "text", name: "reference", label: text.reference, hint: text.referenceHint, optional: true },
        ]}
      />
    </AccountsScreen>
  );
}
