import "server-only";
import type { Enquiry } from "@/lib/enquiry";

// Saves enquiries in the Supabase database through its web interface.
// Settings (see docs/SETTINGS.md): SUPABASE_URL, SUPABASE_SECRET_KEY.

type Settings = Record<string, string | undefined>;
const TIMEOUT_MS = 10_000;

export type SaveInput = {
  enquiry: Enquiry;
  facilityId: string;
  consentAt: Date;
  consentText: string;
};

export type SaveResult =
  | { ok: true; id: string }
  | { ok: false; reason: "notConfigured" | "rejected" | "unreachable" };

function connection(settings: Settings) {
  const url = settings.SUPABASE_URL;
  const key = settings.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  return {
    base: `${url.replace(/\/+$/, "")}/rest/v1/enquiries`,
    headers: { apikey: key, "Content-Type": "application/json" },
  };
}

export async function saveEnquiry(
  input: SaveInput,
  settings: Settings = process.env,
  send: typeof fetch = fetch,
): Promise<SaveResult> {
  const db = connection(settings);
  if (!db) {
    console.error("Enquiry not saved: SUPABASE_URL or SUPABASE_SECRET_KEY is not set.");
    return { ok: false, reason: "notConfigured" };
  }
  const { enquiry } = input;
  const row = {
    facility_id: input.facilityId,
    name: enquiry.name,
    phone: enquiry.phone,
    stay_for: enquiry.stayFor,
    stay_length: enquiry.stayLength,
    preferred_dates: enquiry.preferredDates ?? null,
    room_type: enquiry.roomType,
    message: enquiry.message ?? null,
    consent_at: input.consentAt.toISOString(),
    consent_text: input.consentText,
  };

  let response: Response;
  try {
    response = await send(`${db.base}?select=id`, {
      method: "POST",
      headers: { ...db.headers, Prefer: "return=representation" },
      body: JSON.stringify(row),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    // Only the fact of the failure is logged, never the enquiry itself.
    console.error("Enquiry not saved: could not reach the database.");
    return { ok: false, reason: "unreachable" };
  }
  if (!response.ok) {
    console.error(`Enquiry not saved: the database answered with status ${response.status}.`);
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

/** Records that the email alert for an enquiry reached the NGO inbox. */
export async function markAlertSent(
  id: string,
  settings: Settings = process.env,
  send: typeof fetch = fetch,
): Promise<boolean> {
  const db = connection(settings);
  if (!db || !/^[0-9a-f-]{36}$/i.test(id)) return false;
  try {
    const response = await send(`${db.base}?id=eq.${id}`, {
      method: "PATCH",
      headers: { ...db.headers, Prefer: "return=minimal" },
      body: JSON.stringify({ alert_sent: true }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) console.error(`Alert flag not saved: status ${response.status}.`);
    return response.ok;
  } catch {
    console.error("Alert flag not saved: could not reach the database.");
    return false;
  }
}
