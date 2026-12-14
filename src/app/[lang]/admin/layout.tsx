import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminTextProvider } from "@/components/admin/AdminText";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";

// Staff screens are private: keep them out of search engines.
export async function generateMetadata({ params }: LayoutProps<"/[lang]/admin">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const dict = await getDictionary(lang);
  return { title: dict.admin.metaTitle, robots: { index: false, follow: false } };
}

export default async function AdminLayout({ children, params }: LayoutProps<"/[lang]/admin">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <>
      <header className="bg-leaf-dark text-white print:hidden">
        <div className="mx-auto flex min-h-16 w-full max-w-3xl items-center px-4">
          <Link href={`/${lang}/admin`} className="text-xl font-bold">
            {dict.admin.title}
          </Link>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-3xl px-4 py-6">
        <AdminTextProvider problem={dict.admin.problem}>
          {/* Screens whose address holds an id (e.g. one room) wait here while it is read. */}
          <Suspense fallback={<p>{dict.admin.loading}</p>}>{children}</Suspense>
        </AdminTextProvider>
      </main>
    </>
  );
}
