import { notFound } from "next/navigation";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { dateTimeInIndia, longDate } from "@/lib/dates";
import { getVisit } from "@/lib/inbox/inboxData";
import { nextVisitStatuses } from "@/lib/inbox/statuses";
import { requireStaff } from "@/lib/staff/requireStaff";
import { InboxItem } from "../../InboxItem";
import { StatusButton } from "../../StatusButton";

// Waits inside the staff layout's "Loading…" while the visit request is read.
export default async function VisitPage({ params }: PageProps<"/[lang]/admin/inbox/visits/[id]">) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const fullDict = await getDictionary(lang);
  const dict = fullDict.admin;
  const me = await requireStaff(lang);
  const found = await getVisit(id);
  const text = dict.inbox;

  if (!found) {
    return (
      <StaffShell lang={lang} dict={dict} staff={me} current="inbox">
        <h1 className="text-3xl font-bold text-leaf-dark">{text.heading}</h1>
        <p className="mt-3 text-lg">{text.notFound}</p>
      </StaffShell>
    );
  }
  const { visit, notes } = found;
  const times: Record<string, string> = fullDict.visit.times;
  const details = [
    { label: text.fields.phone, value: visit.phone },
    { label: text.fields.visitDate, value: longDate(visit.visit_date) },
    { label: text.fields.timeOfDay, value: times[visit.time_of_day] ?? visit.time_of_day },
    { label: text.fields.visitors, value: String(visit.visitors) },
    { label: text.fields.received, value: dateTimeInIndia(visit.created_at) },
  ];
  const actions = nextVisitStatuses(visit.status).map((status) => (
    <StatusButton
      key={status}
      lang={lang}
      kind="visit"
      id={visit.id}
      status={status}
      label={status === "confirmed" && visit.status !== "new" ? text.reopen.confirmed : text.visitActions[status]}
      dict={dict}
      primary={status === "confirmed" || status === "visited"}
    />
  ));

  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="inbox">
      <InboxItem
        lang={lang}
        dict={dict}
        kind="visit"
        id={visit.id}
        heading={text.visitHeading.replace("{name}", visit.name)}
        name={visit.name}
        phone={visit.phone}
        statusLabel={text.visitStatus[visit.status]}
        details={details}
        actions={actions}
        notes={notes}
      />
    </StaffShell>
  );
}
