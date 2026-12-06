import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";

export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { home } = await getDictionary(lang);

  return (
    <>
      <section className="rounded-2xl bg-sand px-6 py-10 sm:px-10 sm:py-14">
        <h1 className="text-3xl font-bold leading-tight text-leaf-dark sm:text-5xl">
          {home.heading}
        </h1>
        <p className="mt-4 max-w-2xl text-xl text-ink-soft">{home.intro}</p>
        <p className="mt-6 max-w-2xl rounded-lg border-l-4 border-saffron bg-white px-4 py-3">
          {home.notice}
        </p>
      </section>

      <section aria-labelledby="offer-heading" className="mt-10">
        <h2 id="offer-heading" className="text-2xl font-bold text-leaf-dark">
          {home.offerHeading}
        </h2>
        <ul className="mt-4 grid gap-4 sm:grid-cols-3">
          {home.offers.map((offer) => (
            <li
              key={offer.title}
              className="rounded-xl border border-sand bg-white p-5"
            >
              <h3 className="text-xl font-semibold text-leaf">{offer.title}</h3>
              <p className="mt-2 text-ink-soft">{offer.body}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
