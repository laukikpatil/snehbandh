import "server-only";

// Saves rows in the Supabase database through its web interface.
// Settings (see docs/SETTINGS.md): SUPABASE_URL, SUPABASE_SECRET_KEY.

export type Table = "enquiries" | "visit_requests" | "volunteers";
type Settings = Record<string, string | undefined>;
const TIMEOUT_MS = 10_000;

export type SaveResult =
  | { ok: true; id: string }
  | { ok: false; reason: "notConfigured" | "rejected" | "unreachable" };

function connection(table: Table, settings: Settings) {
  const url = settings.SUPABASE_URL;
  const key = settings.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  return {
    base: `${url.replace(/\/+$/, "")}/rest/v1/${table}`,
    headers: { apikey: key, "Content-Type": "application/json" },
  };
}

/** Adds one row and returns its id. Never logs the row, which holds personal data. */
export async function insertRow(
  table: Table,
  row: Record<string, unknown>,
  settings: Settings = process.env,
  send: typeof fetch = fetch,
): Promise<SaveResult> {
  const db = connection(table, settings);
  if (!db) {
    console.error(`Not saved in ${table}: SUPABASE_URL or SUPABASE_SECRET_KEY is not set.`);
    return { ok: false, reason: "notConfigured" };
  }
  let response: Response;
  try {
    response = await send(`${db.base}?select=id`, {
      method: "POST",
      headers: { ...db.headers, Prefer: "return=representation" },
      body: JSON.stringify(row),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    console.error(`Not saved in ${table}: could not reach the database.`);
    return { ok: false, reason: "unreachable" };
  }
  if (!response.ok) {
    console.error(`Not saved in ${table}: the database answered with status ${response.status}.`);
    return { ok: false, reason: "rejected" };
  }
  const body: unknown = await response.json().catch(() => null);
  const first: unknown = Array.isArray(body) ? body[0] : null;
  const id =
    first && typeof first === "object" && "id" in first && typeof first.id === "string"
      ? first.id
      : "";
  return { ok: true, id };
}

/** Records that the email alert for a saved row reached the NGO inbox. */
export async function markAlertSent(
  table: Table,
  id: string,
  settings: Settings = process.env,
  send: typeof fetch = fetch,
): Promise<boolean> {
  const db = connection(table, settings);
  if (!db || !/^[0-9a-f-]{36}$/i.test(id)) return false;
  try {
    const response = await send(`${db.base}?id=eq.${id}`, {
      method: "PATCH",
      headers: { ...db.headers, Prefer: "return=minimal" },
      body: JSON.stringify({ alert_sent: true }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) console.error(`Alert flag not saved in ${table}: status ${response.status}.`);
    return response.ok;
  } catch {
    console.error(`Alert flag not saved in ${table}: could not reach the database.`);
    return false;
  }
}
