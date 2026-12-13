"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createStaffClient } from "@/lib/supabase/server";

/** Sends the staff member to Google, which returns them to /admin/auth/callback. */
export async function signInWithGoogle(lang: string): Promise<void> {
  const origin = (await headers()).get("origin");
  const supabase = await createStaffClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/${lang}/admin/auth/callback`,
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url || !origin) redirect(`/${lang}/admin/sign-in?problem=failed`);
  redirect(data.url);
}

export async function signOut(lang: string): Promise<void> {
  const supabase = await createStaffClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect(`/${lang}/admin/sign-in?problem=signedOut`);
}
