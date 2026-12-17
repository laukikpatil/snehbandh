import { notFound } from "next/navigation";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { dateTimeInIndia } from "@/lib/dates";
import { getVolunteer } from "@/lib/inbox/inboxData";
import { nextVolunteerStatuses } from "@/lib/inbox/statuses";
import { requireStaff } from "@/lib/staff/requireStaff";
import { InboxItem } from "../../InboxItem";
import { StatusButton } from "../../StatusButton";

// Waits inside the staff layout's "Loading…" while the sign-up is read.
export default async function VolunteerPage({ params }: PageProps<"/[lang]/admin/inbox/volunteers/[id]">) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const fullDict = await getDictionary(lang);
  const dict = fullDict.admin;
  const me = await requireStaff(lang);
  const found = await getVolunteer(id);
  const text = dict.inbox;

  if (!found) {
    return (
      <StaffShell lang={lang} dict={dict} staff={me} current="inbox">
        <h1 className="text-3xl font-bold text-leaf-dark">{text.heading}</h1>
        <p className="mt-3 text-lg">{text.notFound}</p>
      </StaffShell>
    );
  }
  const { volunteer, notes } = found;
  const help: Record<string, string> = fullDict.volunteer.help;
  const details = [
    { label: text.fields.phone, value: volunteer.phone },
    { label: text.fields.email, value: volunteer.email ?? text.notGiven },
    { label: text.fields.helpWith, value: volunteer.help_with.map((h) => help[h] ?? h).join(", ") },
    { label: text.fields.availability, value: volunteer.availability },
    { label: text.fields.volunteerMessage, value: volunteer.message ?? text.notGiven },
    { label: text.fields.received, value: dateTimeInIndia(volunteer.created_at) },
  ];
  const actions = nextVolunteerStatuses(volunteer.status).map((status) => (
    <StatusButton
      key={status}
      lang={lang}
      kind="volunteer"
      id={volunteer.id}
      status={status}
      label={
        status === "contacted" && volunteer.status !== "new" ? text.reopen.contacted : text.volunteerActions[status]
      }
      dict={dict}
      primary={status === "contacted" || status === "active"}
    />
  ));

  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="inbox">
      <InboxItem
        lang={lang}
        dict={dict}
        kind="volunteer"
        id={volunteer.id}
        heading={text.volunteerHeading.replace("{name}", volunteer.name)}
        name={volunteer.name}
        phone={volunteer.phone}
        statusLabel={text.volunteerStatus[volunteer.status]}
        details={details}
        actions={actions}
        notes={notes}
      />
      <p className="mt-6 text-ink-soft">{text.keepNote}</p>
    </StaffShell>
  );
}
