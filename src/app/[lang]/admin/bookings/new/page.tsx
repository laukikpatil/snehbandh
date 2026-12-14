import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffShell } from "@/components/admin/StaffShell";
import { ChoiceGroup } from "@/components/forms/ChoiceGroup";
import { ErrorSummary } from "@/components/forms/ErrorSummary";
import { fieldId, optionId } from "@/components/forms/fieldIds";
import { TextField } from "@/components/forms/TextField";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { freeBeds } from "@/lib/bookings/bookingData";
import { nights, parseStayDates, type StayDates } from "@/lib/bookings/bookingForm";
import { longDate, todayInIndia } from "@/lib/dates";
import { getEnquiry } from "@/lib/inbox/inboxData";
import { requireStaff } from "@/lib/staff/requireStaff";
import { GuestForm } from "./GuestForm";

type Query = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");

export default async function NewBookingPage({ params, searchParams }: PageProps<"/[lang]/admin/bookings/new">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <Screen lang={lang} dict={dict.admin} searchParams={searchParams} />
    </Suspense>
  );
}

async function Screen({ lang, dict, searchParams }: { lang: string; dict: Dictionary["admin"]; searchParams: Promise<Query> }) {
  const me = await requireStaff(lang);
  const query = await searchParams;
  const text = dict.bookings;
  const enquiryId = one(query.enquiry);
  const enquiry = enquiryId ? (await getEnquiry(enquiryId))?.enquiry : undefined;
  const asked = { stayLength: one(query.stayLength), arrival: one(query.arrival), departure: one(query.departure) };
  const searched = Boolean(asked.stayLength || asked.arrival || asked.departure);
  // "Change the dates" comes back with change=1: show the dates again, filled in.
  const parsed = searched && query.change !== "1" ? parseStayDates(asked) : null;
  const start = {
    stayLength: asked.stayLength || enquiry?.stay_length || "short",
    arrival: asked.arrival || todayInIndia(new Date()),
    departure: asked.departure,
  };

  return (
    <StaffShell lang={lang} dict={dict} staff={me} current="bookings">
      <p>
        <Link href={`/${lang}/admin/bookings`} className="inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4">
          {text.back}
        </Link>
      </p>
      <h1 className="mt-2 text-3xl font-bold text-leaf-dark">{text.newHeading}</h1>
      {enquiry ? <p className="mt-2 text-lg">{text.fromEnquiry.replace("{name}", enquiry.name)}</p> : null}
      {parsed?.ok ? (
        <BedStep lang={lang} dict={dict} dates={parsed.value} enquiryId={enquiry?.id ?? ""} guest={enquiry} />
      ) : (
        <DatesStep dict={dict} start={start} errors={parsed && !parsed.ok ? parsed.errors : {}} enquiryId={enquiry?.id ?? ""} />
      )}
    </StaffShell>
  );
}

function DatesStep({
  dict,
  start,
  errors,
  enquiryId,
}: {
  dict: Dictionary["admin"];
  start: { stayLength: string; arrival: string; departure: string };
  errors: Partial<Record<string, string>>;
  enquiryId: string;
}) {
  const text = dict.bookings;
  const messages: Record<string, string> = dict.errors;
  const error = (name: string) => (errors[name] ? (messages[errors[name]] ?? dict.errors.required) : undefined);
  const items = [
    { name: "stayLength", label: text.stayLength, anchor: optionId("stayLength", "short") },
    { name: "arrival", label: text.arrival, anchor: fieldId("arrival") },
    { name: "departure", label: text.departure, anchor: fieldId("departure") },
  ].flatMap((f) => {
    const message = error(f.name);
    return message ? [{ anchor: f.anchor, label: f.label, message }] : [];
  });
  return (
    <section aria-labelledby="dates-heading" className="mt-6">
      <h2 id="dates-heading" className="text-2xl font-bold text-leaf-dark">
        {text.stepDates}
      </h2>
      {/* A plain form: the dates go in the address, so "Change the dates" can come back here. */}
      <form method="get" noValidate className="mt-4 space-y-6">
        {items.length > 0 ? <ErrorSummary heading={dict.errorSummary} items={items} /> : null}
        {enquiryId ? <input type="hidden" name="enquiry" value={enquiryId} /> : null}
        <ChoiceGroup
          name="stayLength"
          legend={text.stayLength}
          defaultValue={start.stayLength}
          error={error("stayLength")}
          options={[
            { value: "short", label: text.stayLengths.short },
            { value: "long", label: text.stayLengths.long },
          ]}
        />
        <TextField name="arrival" label={text.arrival} type="date" defaultValue={start.arrival} error={error("arrival")} />
        <TextField
          name="departure"
          label={text.departure}
          type="date"
          hint={text.departureHint}
          optionalText={dict.rooms.optional}
          defaultValue={start.departure}
          error={error("departure")}
        />
        <button
          type="submit"
          className="inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-leaf px-8 text-lg font-semibold text-white hover:bg-leaf-dark sm:w-auto"
        >
          {text.findBeds}
        </button>
      </form>
    </section>
  );
}

async function BedStep({
  lang,
  dict,
  dates,
  enquiryId,
  guest,
}: {
  lang: string;
  dict: Dictionary["admin"];
  dates: StayDates;
  enquiryId: string;
  guest?: { name: string; phone: string };
}) {
  const text = dict.bookings;
  const beds = await freeBeds(dates);
  const count = nights(dates);
  const span =
    dates.departure === null
      ? text.openEnded.replace("{arrival}", longDate(dates.arrival))
      : text.dates.replace("{arrival}", longDate(dates.arrival)).replace("{departure}", longDate(dates.departure));
  const nightsText =
    count === null ? text.stayLengths.long : count === 1 ? text.nights.one : text.nights.other.replace("{count}", String(count));
  const back = new URLSearchParams({ stayLength: dates.stayLength, arrival: dates.arrival, departure: dates.departure ?? "" });
  if (enquiryId) back.set("enquiry", enquiryId);
  back.set("change", "1");
  return (
    <section aria-labelledby="bed-heading" className="mt-6">
      <p className="rounded-xl border-2 border-sand bg-white p-4 text-lg">
        {text.datesChosen.replace("{dates}", span).replace("{nights}", nightsText)}{" "}
        <Link
          href={`/${lang}/admin/bookings/new?${back}`}
          className="inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4"
        >
          {text.changeDates}
        </Link>
      </p>
      <h2 id="bed-heading" className="mt-6 text-2xl font-bold text-leaf-dark">
        {text.stepBed}
      </h2>
      {beds.length === 0 ? (
        <p className="mt-3 text-lg">{text.noBeds}</p>
      ) : (
        <GuestForm
          lang={lang}
          dict={dict}
          dates={{ stayLength: dates.stayLength, arrival: dates.arrival, departure: dates.departure ?? "" }}
          enquiryId={enquiryId}
          start={{ guestName: guest?.name ?? "", guestPhone: guest?.phone ?? "" }}
          beds={beds.map((b) => ({
            value: b.bed_id,
            label: text.bedOption.replace("{room}", b.room_label).replace("{bed}", b.bed_label).replace("{type}", b.room_type),
          }))}
        />
      )}
    </section>
  );
}
