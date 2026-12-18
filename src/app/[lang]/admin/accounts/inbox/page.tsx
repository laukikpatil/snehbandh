import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listSubmissions } from "@/lib/accounts/billsData";
import { dateTimeInIndia } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canSeeAccounts } from "@/lib/staff/roles";
import { AccountsForm } from "../AccountsForm";
import { AccountsScreen } from "../AccountsScreen";
import { dismissSubmission } from "../billActions";
import { formText } from "../formText";

const button =
  "inline-flex min-h-12 items-center rounded-lg bg-leaf px-5 text-lg font-semibold text-white hover:bg-leaf-dark";

export default async function AccountsInboxPage({ params }: PageProps<"/[lang]/admin/accounts/inbox">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <Inbox lang={lang} dict={dict.admin} />
    </Suspense>
  );
}

async function Inbox({ lang, dict }: { lang: string; dict: Dictionary["admin"] }) {
  const me = await requireStaff(lang);
  const text = dict.bills.inbox;
  if (!canSeeAccounts(me)) return <AccountsScreen lang={lang} dict={dict} me={me} heading={text.heading}>{null}</AccountsScreen>;
  const sent = await listSubmissions({ status: "new" });
  return (
    <AccountsScreen lang={lang} dict={dict} me={me} heading={text.heading}>
      <p className="mt-3 text-lg">{text.intro}</p>
      {sent.length === 0 ? (
        <p className="mt-4 text-lg">{text.empty}</p>
      ) : (
        <ul className="mt-4 space-y-4">
          {sent.map((s) => {
            const when = dateTimeInIndia(s.created_at);
            return (
              <li key={s.id} className="grid gap-4 rounded-xl border-2 border-sand bg-white p-4 md:grid-cols-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- a private photo served to signed-in staff only */}
                <img
                  src={`/${lang}/admin/accounts/photo/${s.photo_path}`}
                  alt={text.photoAlt.replace("{email}", s.submitted_by)}
                  className="max-h-80 w-auto rounded-lg"
                />
                <div>
                  <p className="text-ink-soft">{text.sentBy.replace("{email}", s.submitted_by).replace("{date}", when)}</p>
                  <p className="mt-1 text-lg font-semibold">{s.note}</p>
                  {s.amount !== null ? <p>{text.amount.replace("{amount}", formatRupees(s.amount))}</p> : null}
                  <p className="mt-3">
                    <Link
                      href={`/${lang}/admin/accounts/bills/new?from=${s.id}`}
                      aria-label={text.recordLabel.replace("{email}", s.submitted_by).replace("{date}", when)}
                      className={button}
                    >
                      {text.record}
                    </Link>
                  </p>
                  <details className="mt-3">
                    <summary className="inline-flex min-h-12 cursor-pointer items-center font-semibold text-leaf underline underline-offset-4">
                      {text.notNeeded}
                    </summary>
                    <AccountsForm
                      action={dismissSubmission.bind(null, lang, s.id)}
                      submit={{ label: text.notNeeded, pendingLabel: text.closing }}
                      text={formText(dict)}
                      fields={[{ kind: "text", name: "reason", label: text.notNeededReason, multiline: true }]}
                    />
                  </details>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </AccountsScreen>
  );
}
