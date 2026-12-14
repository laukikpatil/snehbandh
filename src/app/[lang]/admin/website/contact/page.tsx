import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { readTexts } from "@/lib/content/contentData";
import { textGroups, textKinds } from "@/lib/content/textFields";
import { requireStaff } from "@/lib/staff/requireStaff";
import { saveTextForm } from "../actions";
import { ContentForm, type ContentField } from "../ContentForm";
import { WebsiteScreen } from "../WebsiteScreen";

export default async function Page({ params }: PageProps<"/[lang]/admin/website/contact">) {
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
  const saved = await readTexts();
  const keys = textGroups.contact;
  const kinds = { phone: "tel", email: "email", line: "text", paragraphs: "long" } as const;
  const fields: ContentField[] = keys.map((key) => ({
    name: key,
    label: dict.website.fields[key].label,
    hint: dict.website.fields[key].hint,
    optional: true,
    kind: kinds[textKinds[key].kind],
  }));
  const section = dict.website.sections.contact;
  return (
    <WebsiteScreen lang={lang} dict={dict} me={me} heading={section.title} intro={dict.website.blankHint} publicPage="/contact">
      <ContentForm
        dict={dict}
        action={saveTextForm.bind(null, lang, "contact")}
        fields={fields}
        start={Object.fromEntries(keys.map((key) => [key, saved[key] ?? ""]))}
        saveLabel={dict.website.save}
      />
    </WebsiteScreen>
  );
}
