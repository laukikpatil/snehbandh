import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listSubmissions } from "@/lib/accounts/billsData";
import { dateTimeInIndia } from "@/lib/dates";
import { requireStaff } from "@/lib/staff/requireStaff";
import { AccountsForm } from "../accounts/AccountsForm";
import { sendBillPhoto } from "../accounts/billActions";
import { formText } from "../accounts/formText";

export default async function SendBillPage({ params }: PageProps<"/[lang]/admin/send-bill">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <SendBill lang={lang} dict={dict.admin} />
    </Suspense>
  );
}

// Any staff member can send a bill photo; they see only what they sent.
async function SendBill({ lang, dict }: { lang: string; dict: Dictionary["admin"] }) {
  const me = await requireStaff(lang);
  const text = dict.bills.send;
  const mine = await listSubmissions({ sentBy: me.email });
  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="sendBill">
      <h1 className="text-3xl font-bold text-leaf-dark">{text.heading}</h1>
      <p className="mt-2 max-w-3xl text-lg">{text.intro}</p>
      <div className="max-w-2xl">
        <AccountsForm
          action={sendBillPhoto.bind(null, lang)}
          submit={{ label: text.send, pendingLabel: text.sending }}
          text={{ ...formText(dict, { saved: text.sent }), optional: text.optional }}
          fields={[
            { kind: "photo", name: "photo", label: text.photo, hint: text.photoHint },
            { kind: "text", name: "note", label: text.note, hint: text.noteHint, multiline: true },
            { kind: "text", name: "amount", label: text.amount, hint: text.amountHint, numeric: true, optional: true },
          ]}
        />
      </div>
      <h2 className="mt-8 text-2xl font-bold text-leaf-dark">{text.mineHeading}</h2>
      {mine.length === 0 ? (
        <p className="mt-3 text-lg">{text.mineEmpty}</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {mine.map((s) => (
            <li key={s.id} className="rounded-xl border-2 border-sand bg-white p-4">
              <p className="text-lg">{text.mineRow.replace("{date}", dateTimeInIndia(s.created_at)).replace("{note}", s.note)}</p>
              <p className="font-semibold">{text.states[s.status]}</p>
            </li>
          ))}
        </ul>
      )}
    </StaffShell>
  );
}
