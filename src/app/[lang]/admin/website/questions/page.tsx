import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { listFaq } from "@/lib/content/contentData";
import { requireStaff } from "@/lib/staff/requireStaff";
import { ListItem, SavedNotice } from "../ListItems";
import { StartDraftsButton } from "../StartDraftsButton";
import { WebsiteScreen } from "../WebsiteScreen";

const button =
  "inline-flex min-h-12 items-center justify-center rounded-lg bg-leaf px-6 text-lg font-semibold text-white hover:bg-leaf-dark";

export default async function QuestionsPage({ params, searchParams }: PageProps<"/[lang]/admin/website/questions">) {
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
  const [items, query] = await Promise.all([listFaq(), searchParams]);
  const text = dict.website.questions;
  return (
    <WebsiteScreen lang={lang} dict={dict} me={me} heading={text.heading} intro={text.intro} publicPage="/faq">
      <SavedNotice show={query.saved === "1"} text={dict.website.saved} />
      <p className="mt-4">
        <Link href={`/${lang}/admin/website/questions/new`} className={button}>
          {text.add}
        </Link>
      </p>
      {items.length === 0 ? (
        <div className="mt-6 space-y-3 rounded-xl border-2 border-sand bg-white p-4">
          <p className="text-lg">{text.none}</p>
          <p>{text.startHint}</p>
          <StartDraftsButton lang={lang} label={text.startFromDrafts} pendingLabel={text.starting} results={dict.website.results} />
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {items.map((item) => (
            <ListItem
              key={item.id}
              title={item.question}
              detail={item.answer.length > 120 ? `${item.answer.slice(0, 120)}…` : item.answer}
              hidden={!item.active}
              hiddenLabel={text.hidden}
              href={`/${lang}/admin/website/questions/${item.id}`}
              linkText={text.edit}
              linkLabel={text.editLabel.replace("{name}", item.question)}
            />
          ))}
        </ul>
      )}
    </WebsiteScreen>
  );
}
