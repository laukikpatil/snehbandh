import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { requireStaff } from "@/lib/staff/requireStaff";
import { canManageStaff, type StaffMember } from "@/lib/staff/roles";
import { listStaff } from "@/lib/staff/staffData";
import { AddStaffForm } from "./AddStaffForm";
import type { StaffChange } from "./actions";
import { StaffRowButton } from "./StaffRowButton";

export default async function StaffPage({ params }: PageProps<"/[lang]/admin/staff">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <StaffScreen lang={lang} dict={dict.admin} />
    </Suspense>
  );
}

async function StaffScreen({ lang, dict }: { lang: string; dict: Dictionary["admin"] }) {
  const me = await requireStaff(lang);
  const text = dict.staff;
  if (!canManageStaff(me.role)) {
    return (
      <StaffShell lang={lang} dict={dict} staff={me} current="staff">
        <h1 className="text-3xl font-bold text-leaf-dark">{text.heading}</h1>
        <p className="mt-3 text-lg">{text.onlySuperAdmins}</p>
      </StaffShell>
    );
  }
  const staff = await listStaff();
  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="staff">
      <h1 className="text-3xl font-bold text-leaf-dark">{text.heading}</h1>
      <p className="mt-3 text-lg">{text.intro}</p>
      <section aria-labelledby="list-heading" className="mt-8">
        <h2 id="list-heading" className="text-2xl font-bold text-leaf-dark">
          {text.listHeading}
        </h2>
        <ul className="mt-4 space-y-4">
          {staff.map((person) => (
            <StaffCard key={person.id} lang={lang} dict={dict} person={person} isMe={person.id === me.id} />
          ))}
        </ul>
      </section>
      <section aria-labelledby="add-heading" className="mt-10 rounded-2xl bg-sand p-6">
        <h2 id="add-heading" className="text-2xl font-bold text-leaf-dark">
          {text.addHeading}
        </h2>
        <AddStaffForm lang={lang} dict={dict} />
      </section>
    </StaffShell>
  );
}

function StaffCard({
  lang,
  dict,
  person,
  isMe,
}: {
  lang: string;
  dict: Dictionary["admin"];
  person: StaffMember;
  isMe: boolean;
}) {
  const text = dict.staff;
  const button = (change: StaffChange) => (
    <StaffRowButton
      lang={lang}
      id={person.id}
      change={change}
      label={text[change]}
      savingLabel={text.saving}
      results={text.results}
    />
  );
  return (
    <li className="rounded-xl border-2 border-sand bg-white p-4">
      <p className="text-lg font-bold">
        {person.name} {isMe ? <span className="font-normal text-ink-soft">{text.you}</span> : null}
      </p>
      <p className="break-all text-ink-soft">{person.email}</p>
      <p className="mt-1 font-semibold">{person.active ? dict.roles[person.role] : text.noAccess}</p>
      {person.active && person.role === "staff" && person.care ? <p className="text-ink-soft">{text.careLabel}</p> : null}
      {person.active && person.role === "staff" && person.accounts ? (
        <p className="text-ink-soft">{text.accountsLabel}</p>
      ) : null}
      {/* No buttons on your own card, so nobody locks themselves out by accident. */}
      {isMe ? null : (
        <div className="mt-3 flex flex-wrap gap-3">
          {person.active ? (
            <>
              {button(person.role === "staff" ? "makeSuperAdmin" : "makeStaff")}
              {person.role === "staff" ? button(person.care ? "removeCare" : "makeCare") : null}
              {person.role === "staff" ? button(person.accounts ? "removeAccounts" : "makeAccounts") : null}
              {button("removeAccess")}
            </>
          ) : (
            button("giveAccessBack")
          )}
        </div>
      )}
    </li>
  );
}
