import type { ReactNode } from "react";

/** Standard page: a title band with a short introduction, then sections. */
export function PageTemplate({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <>
      <header className="rounded-2xl bg-sand px-6 py-8 sm:px-10 sm:py-10">
        <h1 className="text-3xl font-bold leading-tight text-leaf-dark sm:text-4xl">
          {title}
        </h1>
        <p className="mt-3 max-w-2xl text-xl text-ink-soft">{intro}</p>
      </header>
      {children}
    </>
  );
}

/** A titled section inside a page. `id` must be unique on the page. */
export function PageSection({
  id,
  heading,
  children,
}: {
  id: string;
  heading: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-heading`} className="mt-10">
      <h2 id={`${id}-heading`} className="text-2xl font-bold text-leaf-dark">
        {heading}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}
