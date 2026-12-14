import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listTeam } from "@/lib/content/contentData";
import { requireStaff } from "@/lib/staff/requireStaff";
import { ListItem, SavedNotice } from "../ListItems";
import { WebsiteScreen } from "../WebsiteScreen";

const button =
  "inline-flex min-h-12 items-center justify-center rounded-lg bg-leaf px-6 text-lg font-semibold text-white hover:bg-leaf-dark";

export default async function TeamPage({ params, searchParams }: PageProps<"/[lang]/admin/website/team">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<p>{dict.admin.loading}</p>}>
      <Screen lang={lang} dict={dict.admin} searchParams={searchParams} />
    </Suspense>
  );
}

async function Screen({
  lang,
  dict,
  searchParams,
}: {
  lang: string;
  dict: Dictionary["admin"];
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await requireStaff(lang);
  const [members, query] = await Promise.all([listTeam(), searchParams]);
  const text = dict.website.team;
  return (
    <WebsiteScreen lang={lang} dict={dict} me={me} heading={text.heading} intro={text.intro} publicPage="/about">
      <SavedNotice show={query.saved === "1"} text={dict.website.saved} />
      <p className="mt-4">
        <Link href={`/${lang}/admin/website/team/new`} className={button}>
          {text.add}
        </Link>
      </p>
      {members.length === 0 ? (
        <p className="mt-6 text-lg">{text.none}</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {members.map((m) => (
            <ListItem
              key={m.id}
              title={m.name}
              detail={m.role}
              hidden={!m.active}
              hiddenLabel={text.hidden}
              href={`/${lang}/admin/website/team/${m.id}`}
              linkText={text.edit}
              linkLabel={text.editLabel.replace("{name}", m.name)}
            />
          ))}
        </ul>
      )}
    </WebsiteScreen>
  );
}
