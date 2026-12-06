import Link from "next/link";
import { defaultLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";

export default async function NotFound() {
  const { notFound } = await getDictionary(defaultLocale);
  return (
    <section className="py-10">
      <h1 className="text-3xl font-bold text-leaf-dark">{notFound.heading}</h1>
      <p className="mt-3 text-xl text-ink-soft">{notFound.body}</p>
      <Link
        href={`/${defaultLocale}`}
        className="mt-6 inline-flex min-h-12 items-center rounded-lg bg-leaf px-6 font-semibold text-white hover:bg-leaf-dark"
      >
        {notFound.home}
      </Link>
    </section>
  );
}
