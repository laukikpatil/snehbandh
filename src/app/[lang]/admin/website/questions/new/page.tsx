import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { requireStaff } from "@/lib/staff/requireStaff";
import { saveFaqForm } from "../../actions";
import { ContentForm } from "../../ContentForm";
import { WebsiteScreen } from "../../WebsiteScreen";
import { questionFields } from "../fields";

export default async function NewPage({ params }: PageProps<"/[lang]/admin/website/questions/new">) {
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
  const text = dict.website.questions;
  return (
    <WebsiteScreen lang={lang} dict={dict} me={me} heading={text.newHeading} back={`/${lang}/admin/website/questions`} backLabel={text.heading}>
      <ContentForm dict={dict} action={saveFaqForm.bind(null, lang, null)} fields={questionFields(dict)} start={{ sortOrder: "", active: "yes" }} saveLabel={text.save} />
    </WebsiteScreen>
  );
}
