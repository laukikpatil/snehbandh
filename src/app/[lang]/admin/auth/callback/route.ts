import { NextResponse, type NextRequest } from "next/server";
import { createStaffClient } from "@/lib/supabase/server";

// Google (through Supabase) sends the staff member back here with a one-time
// code, which is swapped for a sign-in kept in cookies.
export async function GET(request: NextRequest, { params }: RouteContext<"/[lang]/admin/auth/callback">) {
  const { lang } = await params;
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  if (code) {
    const supabase = await createStaffClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}/${lang}/admin`);
  }
  // Supabase reports a refused account (not on the staff list) as an error.
  const problem = searchParams.has("error") ? "refused" : "failed";
  return NextResponse.redirect(`${origin}/${lang}/admin/sign-in?problem=${problem}`);
}
