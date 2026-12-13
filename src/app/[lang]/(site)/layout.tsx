import { notFound } from "next/navigation";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";

/** The public website: menu at the top, address and links at the bottom. */
export default async function SiteLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <>
      <SiteHeader lang={lang} dict={dict} />
      <main id="main" className="mx-auto w-full max-w-5xl px-4 py-8">
        {children}
      </main>
      <SiteFooter lang={lang} dict={dict} />
    </>
  );
}
