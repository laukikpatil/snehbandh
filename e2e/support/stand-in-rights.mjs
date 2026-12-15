// The "resident's own data" part of the Supabase stand-in (see
// stand-in-services.mjs). It follows the same rules as the real database
// (supabase/migrations/*_resident_data_rights.sql): super admins only, never
// during a stay, a keeping period of one year after the last stay, and what
// is cleared (phone, ID, contacts, health notes, the stays' phone numbers).
import { isSuperAdmin, log, signedInEmail, activeStaff } from "./stand-in-auth.mjs";
import { bookings } from "./stand-in-bookings.mjs";
import { removeHealthNotes } from "./stand-in-health.mjs";
import { removeContactsOf, residentById, residentsList } from "./stand-in-residents.mjs";

const todayInIndia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const yearAgo = () => {
  const d = new Date(`${todayInIndia()}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() - 1);
  return d.toISOString().slice(0, 10);
};
const stays = (id) => bookings.filter((b) => b.resident_id === id);
const live = (id) => stays(id).some((b) => b.status === "reserved" || b.status === "checked_in");
const lastDay = (r) =>
  stays(r.id).map((b) => b.departure ?? b.arrival).sort().at(-1) ?? r.created_at.slice(0, 10);
const pastKeeping = (r) => !live(r.id) && lastDay(r) <= yearAgo();

/** Handles a request about a resident's own data; returns false otherwise. */
export function handleRights({ method, url, body, headers }, reply) {
  const path = new URL(url, "http://localhost").pathname;
  const me = signedInEmail(headers);
  if (!me) return false;

  if (path === "/rest/v1/rpc/residents_past_keeping" && method === "POST") {
    if (!activeStaff(me)) return reply(200, []);
    const rows = residentsList()
      .filter((r) => r.details_removed_on === null && pastKeeping(r))
      .map((r) => ({ id: r.id, full_name: r.full_name, last_day: lastDay(r) }));
    return reply(200, rows);
  }

  if (path === "/rest/v1/rpc/remove_resident_details" && method === "POST") {
    const { p_resident_id: id, p_reason: reason } = JSON.parse(body);
    if (!isSuperAdmin(me)) return reply(403, { code: "42501", message: "Only super admins" });
    const resident = residentById(id);
    if (!resident || resident.details_removed_on) return reply(403, { code: "42501", message: "No such resident" });
    if (live(id)) return reply(400, { code: "23514", message: "live stay", hint: "live_stay" });
    if (reason === "keeping_period" && !pastKeeping(resident)) {
      return reply(400, { code: "23514", message: "too soon", hint: "too_soon" });
    }
    removeContactsOf(id, me);
    removeHealthNotes(id, me);
    for (const b of stays(id)) {
      if (b.guest_phone !== null) {
        b.guest_phone = null;
        log(me, "changed", b, { guest_phone: { hidden: true } }, "bookings");
      }
    }
    Object.assign(resident, { phone: null, id_type: null, id_last4: null, details_removed_on: todayInIndia(), removal_reason: reason });
    log(me, "changed", resident, { phone: { hidden: true }, details_removed_on: { from: null, to: todayInIndia() } }, "residents");
    return reply(204);
  }
  return false;
}
