import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { supabaseConfig } from "./config";

/**
 * A database connection acting as the signed-in staff member, so the
 * database's own access rules decide what they may see and change.
 * Sign-in is kept in cookies; the proxy refreshes it on each request.
 */
export async function createStaffClient() {
  const { url, publishableKey } = supabaseConfig();
  // The client reads the clock as it starts; this marks it as request-time work.
  await io();
  const cookieStore = await cookies();
  return createServerClient(url, publishableKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Pages cannot write cookies; the proxy already refreshed them.
        }
      },
    },
  });
}
