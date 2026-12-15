import "server-only";

// Calls a database function with the server's secret key, for work no staff
// member is signed in for (Razorpay's payment messages).
// Settings (see docs/SETTINGS.md): SUPABASE_URL, SUPABASE_SECRET_KEY.

type Settings = Record<string, string | undefined>;
const TIMEOUT_MS = 10_000;

export type FunctionResult = { ok: true; value: unknown } | { ok: false; hint: string | null };

/** Never logs the arguments, which can hold payment references. */
export async function callServerFunction(
  name: "record_payment_link_paid" | "record_payment_link_closed",
  args: Record<string, unknown>,
  settings: Settings = process.env,
  send: typeof fetch = fetch,
): Promise<FunctionResult> {
  const url = settings.SUPABASE_URL;
  const key = settings.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    console.error(`Could not run ${name}: SUPABASE_URL or SUPABASE_SECRET_KEY is not set.`);
    return { ok: false, hint: null };
  }
  try {
    const response = await send(`${url.replace(/\/+$/, "")}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const hint = body && typeof body === "object" && "hint" in body && typeof body.hint === "string" ? body.hint : null;
      console.error(`${name} was refused by the database (status ${response.status}${hint ? `, ${hint}` : ""}).`);
      return { ok: false, hint };
    }
    return { ok: true, value: body };
  } catch {
    console.error(`Could not reach the database to run ${name}.`);
    return { ok: false, hint: null };
  }
}
