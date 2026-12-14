import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { listFaq } from "@/lib/content/contentData";
import { requireStaff } from "@/lib/staff/requireStaff";
import { saveFaqForm } from "../../actions";
import { ContentForm } from "../../ContentForm";
import { WebsiteScreen } from "../../WebsiteScreen";
import { questionFields } from "../fields";

// Waits inside the staff layout's "Loading…" while the question is read.
export default async function EditQuestionPage({ params }: PageProps<"/[lang]/admin/website/questions/[id]">) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const dict = (await getDictionary(lang)).admin;
  const me = await requireStaff(lang);
  const item = (await listFaq()).find((q) => q.id === id);
  const text = dict.website.questions;
  return (
    <WebsiteScreen lang={lang} dict={dict} me={me} heading={text.editHeading} back={`/${lang}/admin/website/questions`} backLabel={text.heading}>
      {item ? (
        <ContentForm
          dict={dict}
          action={saveFaqForm.bind(null, lang, item.id)}
          fields={questionFields(dict)}
          start={{ question: item.question, answer: item.answer, sortOrder: String(item.sort_order), active: item.active ? "yes" : "" }}
          saveLabel={text.save}
        />
      ) : (
        <p className="mt-3 text-lg">{dict.website.results.notFound}</p>
      )}
    </WebsiteScreen>
  );
}
