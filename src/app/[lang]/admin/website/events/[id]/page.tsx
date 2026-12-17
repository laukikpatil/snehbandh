import { notFound } from "next/navigation";
import { SitePhoto } from "@/components/SitePhoto";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { listEvents, listPhotos } from "@/lib/content/contentData";
import { photoUrl } from "@/lib/content/publicContent";
import { requireStaff } from "@/lib/staff/requireStaff";
import { saveEventForm } from "../../actions";
import { ContentForm } from "../../ContentForm";
import { PhotoUploadForm } from "../../PhotoUploadForm";
import { WebsiteScreen } from "../../WebsiteScreen";
import { eventFields, eventStart } from "../fields";

// Waits inside the staff layout's "Loading…" while the event is read.
export default async function EditEventPage({ params }: PageProps<"/[lang]/admin/website/events/[id]">) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const dict = (await getDictionary(lang)).admin;
  const me = await requireStaff(lang);
  const [events, photos] = await Promise.all([listEvents(), listPhotos()]);
  const event = events.find((e) => e.id === id);
  const photo = photos.find((p) => p.place === "event" && p.event_id === id && p.active);
  const text = dict.website.events;
  return (
    <WebsiteScreen
      lang={lang}
      dict={dict}
      me={me}
      heading={text.editHeading}
      back={`/${lang}/admin/website/events`}
      backLabel={text.heading}
      publicPage="/events"
    >
      {event ? (
        <>
          <ContentForm
            dict={dict}
            action={saveEventForm.bind(null, lang, event.id)}
            fields={eventFields(dict)}
            start={eventStart(event)}
            saveLabel={text.save}
          />
          <section aria-labelledby="photo-heading" className="mt-10">
            <h2 id="photo-heading" className="text-2xl font-bold text-leaf-dark">
              {text.photoHeading}
            </h2>
            <p className="mt-2 text-ink-soft">{text.photoNote}</p>
            {photo ? (
              <div className="mt-3 max-w-sm">
                <SitePhoto photo={{ src: photoUrl(photo.path), alt: photo.alt_text }} className="h-56" />
              </div>
            ) : (
              <p className="mt-3 text-lg">{text.noPhoto}</p>
            )}
            <PhotoUploadForm lang={lang} dict={dict} places={[]} fixedPlace={`event:${event.id}`} />
          </section>
        </>
      ) : (
        <p className="mt-3 text-lg">{dict.website.results.notFound}</p>
      )}
    </WebsiteScreen>
  );
}
