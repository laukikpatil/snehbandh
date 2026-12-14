import { notFound } from "next/navigation";
import { SitePhoto } from "@/components/SitePhoto";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { listPhotos } from "@/lib/content/contentData";
import { photoUrl } from "@/lib/content/publicContent";
import { requireStaff } from "@/lib/staff/requireStaff";
import { savePhotoForm } from "../../actions";
import { ContentForm } from "../../ContentForm";
import { WebsiteScreen } from "../../WebsiteScreen";

// Waits inside the staff layout's "Loading…" while the photo is read.
export default async function EditPhotoPage({ params }: PageProps<"/[lang]/admin/website/photos/[id]">) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const dict = (await getDictionary(lang)).admin;
  const me = await requireStaff(lang);
  const photo = (await listPhotos()).find((p) => p.id === id);
  const text = dict.website.photos;
  return (
    <WebsiteScreen lang={lang} dict={dict} me={me} heading={text.editHeading} back={`/${lang}/admin/website/photos`} backLabel={text.heading}>
      {photo ? (
        <>
          <div className="mt-4 max-w-md">
            <SitePhoto photo={{ src: photoUrl(photo.path), alt: photo.alt_text }} className="h-64" />
          </div>
          <ContentForm
            dict={dict}
            action={savePhotoForm.bind(null, lang, photo.id)}
            fields={[
              { name: "altText", label: text.altText, hint: text.altTextHint },
              { name: "sortOrder", label: text.sortOrder, hint: text.sortOrderHint, optional: true, kind: "number" },
              { name: "active", label: text.active, hint: text.activeHint, kind: "checkbox" },
            ]}
            start={{ altText: photo.alt_text, sortOrder: String(photo.sort_order), active: photo.active ? "yes" : "" }}
            saveLabel={text.save}
          />
        </>
      ) : (
        <p className="mt-3 text-lg">{dict.website.results.notFound}</p>
      )}
    </WebsiteScreen>
  );
}
