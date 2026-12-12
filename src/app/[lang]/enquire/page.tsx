import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageTemplate } from "@/components/PageTemplate";
import { organisation } from "@/content/organisation";
import { roomTypes } from "@/content/rooms";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { NOT_SURE, stayForOptions, stayLengthOptions } from "@/lib/enquiry";
import { EnquiryForm } from "./EnquiryForm";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/enquire">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const { enquire } = await getDictionary(lang);
  return { title: enquire.title, description: enquire.intro };
}

export default async function EnquirePage({ params }: PageProps<"/[lang]/enquire">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const { enquire, enquiry } = dict;

  const options = {
    stayFor: stayForOptions.map((value) => ({ value, label: enquiry.stayFor[value] })),
    stayLength: stayLengthOptions.map((value) => ({
      value,
      label: enquiry.stayLength[value],
      hint: enquire.stayLengthHints[value],
    })),
    roomType: [
      ...roomTypes.map(({ id }) => ({ value: id, label: dict.rooms.types[id].name })),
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
        phone={organisation.phones[0] ?? null}
        whatsapp={organisation.whatsapp}
      />
    </PageTemplate>
  );
}
