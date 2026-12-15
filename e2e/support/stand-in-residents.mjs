// The residents part of the Supabase stand-in (see stand-in-services.mjs). It
// follows the same rules as the real database
// (supabase/migrations/*_residents.sql): staff only, consent recorded in the
// recorder's own name, ID kept as type and last 4 only, the stay linked in
// one step, and no personal details in the change log.
import { randomUUID } from "node:crypto";
import { activeStaff, log, signedInEmail } from "./stand-in-auth.mjs";
import { bookings } from "./stand-in-bookings.mjs";

const residents = [];
const contacts = [];
const idTypes = ["aadhaar", "pan", "passport", "voter_id", "driving_licence", "other"];
const eq = (q, name) => q.get(name)?.replace(/^eq\./, "");
const denied = { code: "42501", message: "row-level security" };
const invalid = { code: "23514", message: "check constraint" };
const shownResident = ({ facility_id, created_at, ...rest }) => rest; // eslint-disable-line no-unused-vars
const residentLog = ({ full_name, phone, id_last4, consent_text, ...rest }) => rest; // eslint-disable-line no-unused-vars
const contactLog = ({ name, relationship, phone, ...rest }) => rest; // eslint-disable-line no-unused-vars

const residentOk = (r) =>
  r.full_name?.trim().length >= 2 &&
  (r.id_type === null) === (r.id_last4 === null) &&
  (r.id_type === null || idTypes.includes(r.id_type)) &&
  (r.id_last4 === null || /^[A-Za-z0-9]{4}$/.test(r.id_last4));

const changes = (before, change) =>
  Object.fromEntries(
    Object.entries(change)
      .filter(([key, value]) => before[key] !== value)
      .map(([key, value]) => [key, { from: before[key], to: value }]),
  );

/** For the other resident stand-ins. */
export const residentsList = () => residents;
export const residentById = (id) => residents.find((r) => r.id === id);
export function removeContactsOf(residentId, email) {
  for (let i = contacts.length - 1; i >= 0; i--) {
    if (contacts[i].resident_id !== residentId) continue;
    log(email, "removed", contacts[i], {}, "emergency_contacts");
    contacts.splice(i, 1);
  }
}

/** True if the resident exists (for the health notes stand-in). */
export const residentExists = (id) => residents.some((r) => r.id === id);

/** Handles a staff request about residents or their contacts; returns false otherwise. */
export function handleResidents({ method, url, body, headers }, reply) {
  const address = new URL(url, "http://localhost");
  const path = address.pathname;
  const q = address.searchParams;
  const me = signedInEmail(headers);
  if (!me) return false;
  const staff = activeStaff(me);

  if (path === "/rest/v1/rpc/add_resident" && method === "POST") {
    if (!staff) return reply(403, denied);
    const input = JSON.parse(body);
    const booking = bookings.find((b) => b.id === input.p_booking_id);
    if (!booking) return reply(403, { code: "42501", message: "Booking not found" });
    const resident = {
      id: randomUUID(),
      facility_id: booking.facility_id,
      full_name: input.p_full_name,
      phone: input.p_phone,
      id_type: input.p_id_type,
      id_last4: input.p_id_last4,
      consent_text: input.p_consent_text,
      consent_given_on: input.p_consent_given_on,
      consent_recorded_by: me,
      details_removed_on: null,
      removal_reason: null,
      created_at: new Date().toISOString(),
    };
    if (!residentOk(resident) || !(resident.consent_text?.length >= 20)) return reply(400, invalid);
    residents.push(resident);
    log(me, "added", resident, residentLog(shownResident(resident)), "residents");
    log(me, "changed", booking, { resident_id: { from: booking.resident_id ?? null, to: resident.id } }, "bookings");
    booking.resident_id = resident.id;
    return reply(200, resident.id);
  }

  if (path === "/rest/v1/residents") {
    if (method === "GET") {
      if (!staff) return reply(200, []);
      const id = eq(q, "id");
      const rows = residents
        .filter((r) => !id || r.id === id)
        .sort((a, b) => a.full_name.localeCompare(b.full_name))
        .map(shownResident);
      return reply(200, rows);
    }
    if (method === "PATCH") {
      const resident = residents.find((r) => r.id === eq(q, "id"));
      if (!staff || !resident) return reply(200, []);
      const change = JSON.parse(body);
      if (!residentOk({ ...resident, ...change })) return reply(400, invalid);
      const details = Object.fromEntries(
        Object.entries(changes(resident, change)).map(([key, value]) =>
          ["full_name", "phone", "id_last4"].includes(key) ? [key, { hidden: true }] : [key, value],
        ),
      );
      Object.assign(resident, change);
      if (Object.keys(details).length) log(me, "changed", resident, details, "residents");
      return reply(200, [{ id: resident.id }]);
    }
  }

  if (path === "/rest/v1/emergency_contacts") {
    if (method === "GET") {
      if (!staff) return reply(200, []);
      const id = eq(q, "id");
      const resident = eq(q, "resident_id");
      const onlyActive = q.get("active") === "eq.true";
      const rows = contacts
        .filter((c) => (!id || c.id === id) && (!resident || c.resident_id === resident) && (!onlyActive || c.active))
        .map(({ created_at, ...rest }) => rest); // eslint-disable-line no-unused-vars
      return reply(200, rows);
    }
    if (method === "POST") {
      if (!staff) return reply(403, denied);
      const input = JSON.parse(body);
      if (!residents.some((r) => r.id === input.resident_id)) return reply(409, { code: "23503", message: "No such resident" });
      const contact = { id: randomUUID(), active: true, sort_order: 0, created_at: new Date().toISOString(), ...input };
      contacts.push(contact);
      log(me, "added", contact, contactLog(contact), "emergency_contacts");
      return reply(201);
    }
    if (method === "PATCH") {
      const contact = contacts.find((c) => c.id === eq(q, "id"));
      if (!staff || !contact) return reply(200, []);
      const change = JSON.parse(body);
      const details = Object.fromEntries(
        Object.entries(changes(contact, change)).map(([key, value]) =>
          ["name", "relationship", "phone"].includes(key) ? [key, { hidden: true }] : [key, value],
        ),
      );
      Object.assign(contact, change);
      if (Object.keys(details).length) log(me, "changed", contact, details, "emergency_contacts");
      return reply(200, [{ id: contact.id }]);
    }
  }
  return false;
}
