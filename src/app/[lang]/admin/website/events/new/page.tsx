import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { requireStaff } from "@/lib/staff/requireStaff";
import { saveEventForm } from "../../actions";
import { ContentForm } from "../../ContentForm";
import { WebsiteScreen } from "../../WebsiteScreen";
import { eventFields } from "../fields";

export default async function NewEventPage({ params }: PageProps<"/[lang]/admin/website/events/new">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <Screen lang={lang} dict={dict.admin} />
    </Suspense>
  );
}

async function Screen({ lang, dict }: { lang: string; dict: Dictionary["admin"] }) {
  const me = await requireStaff(lang);
  const text = dict.website.events;
  return (
    <WebsiteScreen lang={lang} dict={dict} me={me} heading={text.newHeading} back={`/${lang}/admin/website/events`} backLabel={text.heading}>
      <ContentForm
        dict={dict}
        action={saveEventForm.bind(null, lang, null)}
        fields={eventFields(dict)}
        start={{ active: "yes" }}
        saveLabel={text.save}
      />
    </WebsiteScreen>
  );
}
