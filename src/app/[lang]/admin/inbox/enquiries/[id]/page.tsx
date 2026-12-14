import Link from "next/link";
import { notFound } from "next/navigation";
import { StaffShell } from "@/components/admin/StaffShell";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { dateTimeInIndia } from "@/lib/dates";
import { NOT_SURE } from "@/lib/enquiry";
import { getEnquiry } from "@/lib/inbox/inboxData";
import { nextEnquiryStatuses } from "@/lib/inbox/statuses";
import { listRoomTypes } from "@/lib/rooms/roomData";
import { requireStaff } from "@/lib/staff/requireStaff";
import { InboxItem } from "../../InboxItem";
import { StatusButton } from "../../StatusButton";

// Waits inside the staff layout's "Loading…" while the enquiry is read.
export default async function EnquiryPage({ params }: PageProps<"/[lang]/admin/inbox/enquiries/[id]">) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const fullDict = await getDictionary(lang);
  const dict = fullDict.admin;
  const me = await requireStaff(lang);
  const [found, types] = await Promise.all([getEnquiry(id), listRoomTypes()]);
  const text = dict.inbox;

  if (!found) {
    return (
      <StaffShell lang={lang} dict={dict} staff={me} current="inbox">
        <h1 className="text-3xl font-bold text-leaf-dark">{text.heading}</h1>
        <p className="mt-3 text-lg">{text.notFound}</p>
      </StaffShell>
    );
  }
  const { enquiry, notes } = found;
  const stayFor: Record<string, string> = fullDict.enquiry.stayFor;
  const stayLength: Record<string, string> = fullDict.enquiry.stayLength;
  const placeholderTypes: Record<string, { name: string }> = fullDict.rooms.types;
  const roomType =
    enquiry.room_type === NOT_SURE
      ? fullDict.enquiry.roomNotSure
      : (types.find((t) => t.id === enquiry.room_type)?.name ?? placeholderTypes[enquiry.room_type]?.name ?? enquiry.room_type);
  const given = (value: string | null) => value || text.notGiven;
  const details = [
    { label: text.fields.phone, value: enquiry.phone },
    { label: text.fields.received, value: dateTimeInIndia(enquiry.created_at) },
    { label: text.fields.stayFor, value: stayFor[enquiry.stay_for] ?? enquiry.stay_for },
    { label: text.fields.stayLength, value: stayLength[enquiry.stay_length] ?? enquiry.stay_length },
    { label: text.fields.preferredDates, value: given(enquiry.preferred_dates) },
    { label: text.fields.roomType, value: roomType },
    { label: text.fields.message, value: given(enquiry.message) },
    ...(enquiry.status === "declined"
      ? [{ label: text.fields.declineReason, value: given(enquiry.decline_reason) }]
      : []),
  ];
  const statusButtons = nextEnquiryStatuses(enquiry.status).map((status) => (
    <StatusButton
      key={status}
      lang={lang}
      kind="enquiry"
      id={enquiry.id}
      status={status}
      label={status === "reviewed" && enquiry.status !== "new" ? text.reopen.reviewed : text.enquiryActions[status]}
      dict={dict}
      withReason={status === "declined"}
      primary={status === "approved"}
    />
  ));
  const actions = (
    <>
      {statusButtons}
      {enquiry.status === "approved" ? (
        <Link
          href={`/${lang}/admin/bookings/new?enquiry=${enquiry.id}`}
          className="inline-flex min-h-12 items-center justify-center rounded-lg bg-leaf px-6 text-lg font-semibold text-white hover:bg-leaf-dark"
        >
          {text.makeBooking}
        </Link>
      ) : null}
    </>
  );

  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="inbox">
      <InboxItem
        lang={lang}
        dict={dict}
        kind="enquiry"
        id={enquiry.id}
        heading={text.enquiryHeading.replace("{name}", enquiry.name)}
        name={enquiry.name}
        phone={enquiry.phone}
        statusLabel={text.enquiryStatus[enquiry.status]}
        details={details}
        actions={actions}
        notes={notes}
      />
    </StaffShell>
  );
}
