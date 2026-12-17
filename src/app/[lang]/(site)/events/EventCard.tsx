import { Missing } from "@/components/Placeholder";
import { Paragraphs } from "@/components/Paragraphs";
import { SitePhoto } from "@/components/SitePhoto";
import type { Dictionary } from "@/i18n/dictionaries";
import { telHref, whatsappHref } from "@/lib/contactLinks";
import type { PublicEvent } from "@/lib/content/events";
import { clockTime, longDate } from "@/lib/dates";

const callButton =
  "inline-flex min-h-12 items-center justify-center rounded-lg bg-leaf px-5 text-lg font-semibold text-white hover:bg-leaf-dark";
const whatsappButton =
  "inline-flex min-h-12 items-center justify-center rounded-lg border-2 border-leaf bg-white px-5 text-lg font-semibold text-leaf hover:bg-cream";

/** One event: photo, when and where, what happens, and how to join (upcoming events only). */
export function EventCard({
  event,
  dict,
  phone,
  whatsapp,
  upcoming,
}: {
  event: PublicEvent;
  dict: Dictionary;
  phone: string | null;
  whatsapp: string | null;
  upcoming: boolean;
}) {
  const text = dict.events;
  const time = event.startTime
    ? event.endTime
      ? text.timeRange.replace("{start}", clockTime(event.startTime)).replace("{end}", clockTime(event.endTime))
      : clockTime(event.startTime)
    : text.allDay;
  const date = longDate(event.date);
  const headingId = `event-${event.id}`;
  return (
    <li>
      <article aria-labelledby={headingId} className="h-full rounded-xl border-2 border-sand bg-white p-5">
        {event.photo ? <SitePhoto photo={event.photo} className="mb-4 h-48 sm:h-56" /> : null}
        <h3 id={headingId} className="text-2xl font-bold text-leaf-dark">
          {event.title}
          {event.cancelled ? <span className="ml-3 rounded bg-sand px-2 align-middle text-lg font-semibold text-ink">{text.cancelled}</span> : null}
        </h3>
        <dl className="mt-3 space-y-1 text-lg">
          <div className="flex flex-wrap gap-x-2">
            <dt className="font-semibold">{text.when}:</dt>
            <dd>
              {date}, {time}
            </dd>
          </div>
          <div className="flex flex-wrap gap-x-2">
            <dt className="font-semibold">{text.where}:</dt>
            <dd className="break-words">{event.place}</dd>
          </div>
        </dl>
        {event.cancelled ? (
          <p className="mt-3 text-lg font-semibold">{text.cancelledNote}</p>
        ) : (
          <Paragraphs text={event.description} className="mt-3 text-lg" />
        )}
        {upcoming && !event.cancelled ? (
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            {phone ? (
              <a href={telHref(phone)} className={callButton}>
                {text.call}
              </a>
            ) : (
              <Missing text={dict.forms.phoneMissing} />
            )}
            {whatsapp ? (
              <a
                href={whatsappHref(whatsapp, text.whatsappMessage.replace("{title}", event.title).replace("{date}", date))}
                className={whatsappButton}
              >
                {text.whatsapp}
              </a>
            ) : (
              <Missing text={dict.forms.whatsappMissing} />
            )}
          </div>
        ) : null}
      </article>
    </li>
  );
}
