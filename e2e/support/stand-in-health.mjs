// The health notes part of the Supabase stand-in (see stand-in-services.mjs).
// It follows the same rules as the real database
// (supabase/migrations/*_health_notes.sql): only care staff and super
// admins can read or change notes, who changed them is the signed-in
// person, and the change log never copies them.
import { isCareStaff, log, signedInEmail } from "./stand-in-auth.mjs";
import { residentExists } from "./stand-in-residents.mjs";

const notes = new Map(); // resident id -> notes
const contentFields = ["doctor_name", "doctor_phone", "medicines", "allergies", "care_needs"];
const limits = { doctor_name: 100, doctor_phone: 40, medicines: 2000, allergies: 1000, care_needs: 2000 };

/** Removes a resident's notes (when their details are removed). */
export function removeHealthNotes(residentId, email) {
  if (notes.delete(residentId)) log(email, "removed", { id: residentId }, {}, "health_notes");
}

/** Handles a request about health notes; returns false otherwise. */
export function handleHealthNotes({ method, url, body, headers }, reply) {
  const address = new URL(url, "http://localhost");
  const me = signedInEmail(headers);
  if (!me) return false;

  if (address.pathname === "/rest/v1/health_notes" && method === "GET") {
    const id = address.searchParams.get("id")?.replace(/^eq\./, "");
    const row = isCareStaff(me) ? notes.get(id) : undefined;
    return reply(200, row ? [row] : []);
  }

  if (address.pathname === "/rest/v1/rpc/save_health_notes" && method === "POST") {
    if (!isCareStaff(me)) return reply(403, { code: "42501", message: "Only care staff can change health notes" });
    const input = JSON.parse(body);
    if (!residentExists(input.p_resident_id)) return reply(409, { code: "23503", message: "No such resident" });
    const change = Object.fromEntries(contentFields.map((f) => [f, input[`p_${f}`] ?? null]));
    if (contentFields.some((f) => change[f] !== null && change[f].length > limits[f])) {
      return reply(400, { code: "23514", message: "check constraint" });
    }
    const before = notes.get(input.p_resident_id);
    const row = { ...change, updated_at: new Date().toISOString(), updated_by: me };
    notes.set(input.p_resident_id, row);
    const record = { id: input.p_resident_id };
    if (!before) log(me, "added", record, { updated_by: me }, "health_notes");
    else {
      const hidden = Object.fromEntries(contentFields.filter((f) => before[f] !== change[f]).map((f) => [f, { hidden: true }]));
      if (Object.keys(hidden).length) log(me, "changed", record, hidden, "health_notes");
    }
    return reply(204);
  }
  return false;
}
