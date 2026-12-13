import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PendingButton } from "@/components/admin/PendingButton";
import { isLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getSignInState } from "@/lib/staff/currentStaff";
import { signInWithGoogle, signOut } from "../actions";

type Problem = keyof Dictionary["admin"]["signIn"]["problems"];

export default async function SignInPage({ params, searchParams }: PageProps<"/[lang]/admin/sign-in">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const text = dict.admin.signIn;
  return (
    <div className="max-w-xl">
      <h1 className="text-3xl font-bold text-leaf-dark">{text.heading}</h1>
      <p className="mt-3 text-lg">{text.intro}</p>
      <Suspense fallback={<p className="mt-6">{dict.admin.loading}</p>}>
        <SignInChoices lang={lang} text={text} searchParams={searchParams} />
      </Suspense>
      <p className="mt-10">
        <Link href={`/${lang}`} className="inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4">
          {text.backToSite}
        </Link>
      </p>
    </div>
  );
}

async function SignInChoices({
  lang,
  text,
  searchParams,
}: {
  lang: string;
  text: Dictionary["admin"]["signIn"];
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const state = await getSignInState();
  if (state.kind === "staff") redirect(`/${lang}/admin`);
  const asked = (await searchParams).problem;
  const problem = typeof asked === "string" && asked in text.problems ? (asked as Problem) : undefined;
  const showProblem = state.kind === "not-staff" ? "notStaff" : problem;

  return (
    <>
      {showProblem ? (
        <p
          role={showProblem === "signedOut" ? "status" : "alert"}
          className={`mt-6 rounded-xl bg-white p-5 text-lg ${showProblem === "signedOut" ? "border-2 border-leaf" : "border-4 border-saffron font-semibold"}`}
        >
          {text.problems[showProblem]}
        </p>
      ) : null}
      <div className="mt-6">
        {state.kind === "not-staff" ? (
          <form action={signOut.bind(null, lang)}>
            <PendingButton label={text.otherAccount} pendingLabel={text.pending} />
          </form>
        ) : (
          <form action={signInWithGoogle.bind(null, lang)}>
            <PendingButton label={text.button} pendingLabel={text.pending} />
          </form>
        )}
      </div>
    </>
  );
}
