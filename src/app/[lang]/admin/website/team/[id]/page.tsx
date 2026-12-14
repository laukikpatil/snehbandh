import { notFound } from "next/navigation";
import { SitePhoto } from "@/components/SitePhoto";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { listPhotos, listTeam } from "@/lib/content/contentData";
import { photoUrl } from "@/lib/content/publicContent";
import { requireStaff } from "@/lib/staff/requireStaff";
import { saveTeamForm } from "../../actions";
import { ContentForm } from "../../ContentForm";
import { PhotoUploadForm } from "../../PhotoUploadForm";
import { WebsiteScreen } from "../../WebsiteScreen";
import { teamFields } from "../fields";

// Waits inside the staff layout's "Loading…" while the team member is read.
export default async function EditTeamMemberPage({ params }: PageProps<"/[lang]/admin/website/team/[id]">) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const dict = (await getDictionary(lang)).admin;
  const me = await requireStaff(lang);
  const [team, photos] = await Promise.all([listTeam(), listPhotos()]);
  const member = team.find((m) => m.id === id);
  const photo = photos.find((p) => p.place === "team" && p.team_member_id === id && p.active);
  const text = dict.website.team;
  return (
    <WebsiteScreen lang={lang} dict={dict} me={me} heading={text.editHeading} back={`/${lang}/admin/website/team`} backLabel={text.heading}>
      {member ? (
        <>
          <ContentForm
            dict={dict}
            action={saveTeamForm.bind(null, lang, member.id)}
            fields={teamFields(dict)}
            start={{ name: member.name, role: member.role, sortOrder: String(member.sort_order), active: member.active ? "yes" : "" }}
            saveLabel={text.save}
          />
          <section aria-labelledby="photo-heading" className="mt-10">
            <h2 id="photo-heading" className="text-2xl font-bold text-leaf-dark">
              {text.photoHeading}
            </h2>
            {photo ? (
              <div className="mt-3 w-48">
                <SitePhoto photo={{ src: photoUrl(photo.path), alt: photo.alt_text }} className="h-56" />
              </div>
            ) : (
              <p className="mt-3 text-lg">{text.noPhoto}</p>
            )}
            <PhotoUploadForm lang={lang} dict={dict} places={[]} fixedPlace={`team:${member.id}`} />
          </section>
        </>
      ) : (
        <p className="mt-3 text-lg">{dict.website.results.notFound}</p>
      )}
    </WebsiteScreen>
  );
}
