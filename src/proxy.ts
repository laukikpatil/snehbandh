import { NextResponse, type NextRequest } from "next/server";
import { isLocale, pickLocale } from "@/i18n/config";
import { refreshStaffSession } from "@/lib/supabase/refreshSession";

// Sends visitors who arrive without a language in the address (e.g. "/")
// to the same page in their preferred language (e.g. "/en"). On staff
// screens (/en/admin/...) it also keeps the staff member signed in.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const [, firstSegment = "", secondSegment = ""] = pathname.split("/");
  if (isLocale(firstSegment)) {
    return secondSegment === "admin" ? refreshStaffSession(request) : undefined;
  }

  const locale = pickLocale(request.headers.get("accept-language"));
  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Skip framework internals and any file with an extension (images, icons).
  matcher: ["/((?!_next|api|.*\\..*).*)"],
};
