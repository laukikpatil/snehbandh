import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTemplate } from "@/components/PageTemplate";
import { PlaceholderBlock } from "@/components/Placeholder";
import { Paragraphs } from "@/components/Paragraphs";
import { isLocale } from "@/i18n/config";
import { siteContent } from "@/lib/content/publicContent";
import { getDictionary } from "@/i18n/dictionaries";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]/faq">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const dict = await getDictionary(lang);
  return pageMetadata(lang, "/faq", {
    title: dict.faq.title,
    description: dict.faq.intro,
    siteName: dict.site.name,
  });
}

type Item = { question: string; answer: string; link?: string; path?: string };

export default async function FaqPage({ params }: PageProps<"/[lang]/faq">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { faq } = await getDictionary(lang);
  const { faq: saved } = await siteContent();
  // Until staff add their own questions, the draft answers are shown, marked as drafts.
  const items: (Item & { checked?: boolean })[] = saved
    ? saved.map((q) => ({ question: q.question, answer: q.answer, checked: true }))
    : faq.items;

  // Each question opens and closes on its own (no script needed), so the
  // page stays short and a visitor can open only what they care about.
  return (
    <PageTemplate title={faq.title} intro={faq.intro}>
      <div className="mt-8 max-w-3xl space-y-3">
        {items.map((item) => (
          <details key={item.question} className="group rounded-xl border-2 border-sand bg-white">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 px-5 py-3 text-xl font-semibold text-leaf-dark [&::-webkit-details-marker]:hidden">
              <h2>{item.question}</h2>
              <span aria-hidden="true" className="text-2xl transition-transform group-open:rotate-45">
                +
              </span>
            </summary>
            <div className="px-5 pb-5">
              {item.checked ? (
                <Paragraphs text={item.answer} className="text-lg" />
              ) : (
                <PlaceholderBlock tag={faq.draftTag}>
                  <p>{item.answer}</p>
                  {item.link && item.path ? (
                    <Link
                      href={`/${lang}${item.path}`}
                      className="mt-2 inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4"
                    >
                      {item.link}
                    </Link>
                  ) : null}
                </PlaceholderBlock>
              )}
            </div>
          </details>
        ))}
      </div>
    </PageTemplate>
  );
}
