import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageTemplate } from "@/components/PageTemplate";
import { siteContent } from "@/lib/content/publicContent";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { pageMetadata } from "@/lib/seo";
import { NOT_SURE, stayForOptions, stayLengthOptions } from "@/lib/enquiry";
import { publicRoomTypes } from "@/lib/rooms/publicRoomTypes";
import { EnquiryForm } from "./EnquiryForm";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/enquire">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const dict = await getDictionary(lang);
  return pageMetadata(lang, "/enquire", {
    title: dict.enquire.title,
    description: dict.enquire.intro,
    siteName: dict.site.name,
  });
}

export default async function EnquirePage({ params }: PageProps<"/[lang]/enquire">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const content = await siteContent();
  const { enquire, enquiry } = dict;
  const rooms = await publicRoomTypes(dict);

  const options = {
    stayFor: stayForOptions.map((value) => ({ value, label: enquiry.stayFor[value] })),
    stayLength: stayLengthOptions.map((value) => ({
      value,
      label: enquiry.stayLength[value],
      hint: enquire.stayLengthHints[value],
    })),
    roomType: [
      ...rooms.map(({ id, name }) => ({ value: id, label: name })),
      { value: NOT_SURE, label: enquiry.roomNotSure },
    ],
  };

  return (
    <PageTemplate title={enquire.title} intro={enquire.intro}>
      <p className="mt-6 max-w-2xl rounded-lg border-l-4 border-saffron bg-white px-4 py-3">
        {enquire.laterNote}
      </p>
      <EnquiryForm
        lang={lang}
        text={enquire}
        forms={dict.forms}
        consent={enquiry.consent}
        options={options}
        phone={content.phones[0] ?? null}
        whatsapp={content.whatsapp}
      />
    </PageTemplate>
  );
}
