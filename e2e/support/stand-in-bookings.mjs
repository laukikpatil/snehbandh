// The bookings part of the Supabase stand-in (see stand-in-services.mjs). It
// follows the same rules as the real database
// (supabase/migrations/*_bookings.sql): no double booking, one stage at a
// time, staff only, and no personal details in the change log.
import { randomUUID } from "node:crypto";
import { activeStaff, log, signedInEmail } from "./stand-in-auth.mjs";
import { beds, rooms, roomTypes } from "./stand-in-rooms.mjs";

export const bookings = [];
const todayInIndia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

/** True when a guest is booked into the bed for today or a later night. */
export const bedHasGuest = (bedId) =>
  bookings.some(
    (b) =>
      b.bed_id === bedId &&
      (b.status === "reserved" || b.status === "checked_in") &&
      (b.departure === null || b.departure > todayInIndia()),
  );
const live = (b) => b.status === "reserved" || b.status === "checked_in";
const overlaps = (a1, d1, a2, d2) => (d2 === null || a1 < d2) && (d1 === null || a2 < d1);
const usableBed = (bedId) => {
  const bed = beds.find((b) => b.id === bedId);
  const room = bed && rooms.find((r) => r.id === bed.room_id);
  return Boolean(bed?.active && room?.active && room.status === "available");
};
const clash = (bedId, arrival, departure, except) =>
  bookings.some((b) => b.id !== except && b.bed_id === bedId && live(b) && overlaps(b.arrival, b.departure, arrival, departure));
const shown = ({ facility_id, ...rest }) => rest; // eslint-disable-line no-unused-vars

/** Handles a staff request about bookings; returns false otherwise. */
export function handleBookings({ method, url, body, headers }, reply) {
  const address = new URL(url, "http://localhost");
  const path = address.pathname;
  const q = address.searchParams;
  const me = signedInEmail(headers);
  if (!me) return false;
  const staff = activeStaff(me);

  if (path === "/rest/v1/bookings" && method === "GET") {
    if (!staff) return reply(200, []);
    const id = q.get("id")?.replace(/^eq\./, "");
    const before = q.get("arrival")?.replace(/^lt\./, "");
    const after = q.get("or")?.match(/departure\.gt\.([\d-]+)/)?.[1];
    const statuses = q.get("status")?.match(/^in\.\((.*)\)$/)?.[1]?.split(",");
    const resident = q.get("resident_id");
    const rows = bookings
      .filter((b) => !id || b.id === id)
      .filter((b) => !resident || (resident === "not.is.null" ? b.resident_id : b.resident_id === resident.replace(/^eq\./, "")))
      .filter((b) => !statuses || statuses.includes(b.status))
      .filter((b) => !before || b.arrival < before)
      .filter((b) => !after || b.departure === null || b.departure > after)
      .sort((a, b) => a.arrival.localeCompare(b.arrival))
      .map(shown);
    return reply(200, rows);
  }

  if (path === "/rest/v1/bookings" && method === "POST") {
    if (!staff) return reply(403, { code: "42501", message: "row-level security" });
    const input = JSON.parse(body);
    if (!usableBed(input.bed_id)) return reply(400, { code: "23514", hint: "bed_unusable", message: "That bed cannot be booked" });
    if (clash(input.bed_id, input.arrival, input.departure)) {
      return reply(409, { code: "23P01", message: "conflicting key value violates exclusion constraint" });
    }
    const booking = { id: randomUUID(), status: "reserved", created_by: me, enquiry_id: null, resident_id: null, ...input };
    bookings.push(booking);
    const { guest_name, guest_phone, ...details } = booking; // eslint-disable-line no-unused-vars
    log(me, "added", booking, details, "bookings");
    return reply(201, { id: booking.id });
  }

  if (path === "/rest/v1/bookings" && method === "PATCH") {
    const booking = bookings.find((b) => b.id === q.get("id")?.replace(/^eq\./, ""));
    if (!staff || !booking) return reply(200, []);
    const change = JSON.parse(body);
    if (change.status === undefined) return changeDates(booking, change, me, reply);
    const { status } = change;
    const allowed = { reserved: ["checked_in", "cancelled"], checked_in: ["checked_out"] };
    if (!(allowed[booking.status] ?? []).includes(status)) {
      return reply(400, { code: "23514", hint: "stage", message: "A booking cannot go there" });
    }
    if (status === "checked_in" && booking.arrival > todayInIndia()) {
      return reply(400, { code: "23514", hint: "too_early", message: "Checked in from the arrival day" });
    }
    log(me, "changed", booking, { status: { from: booking.status, to: status } }, "bookings");
    booking.status = status;
    return reply(200, [{ id: booking.id }]);
  }

  if (path === "/rest/v1/rpc/check_out" && method === "POST") {
    const { p_booking_id, p_today } = JSON.parse(body);
    const booking = bookings.find((b) => b.id === p_booking_id);
    if (!staff || !booking) return reply(403, { code: "42501", message: "Booking not found" });
    if (booking.status !== "checked_in") return reply(400, { code: "23514", hint: "stage", message: "A booking cannot go there" });
    const details = { status: { from: "checked_in", to: "checked_out" } };
    if (booking.departure === null || booking.departure > p_today) {
      const departure = p_today > booking.arrival ? p_today : nextDay(booking.arrival);
      details.departure = { from: booking.departure, to: departure };
      booking.departure = departure;
    }
    booking.status = "checked_out";
    log(me, "changed", booking, details, "bookings");
    return reply(204);
  }

  if (path === "/rest/v1/rpc/free_beds" && method === "POST") {
    if (!staff) return reply(200, []);
    const { p_arrival, p_departure } = JSON.parse(body);
    const free = beds
      .filter((bed) => usableBed(bed.id) && !clash(bed.id, p_arrival, p_departure))
      .map((bed) => {
        const room = rooms.find((r) => r.id === bed.room_id);
        const type = roomTypes.find((t) => t.id === room.room_type_id);
        return { bed_id: bed.id, bed_label: bed.label, room_id: room.id, room_label: room.label, room_type: type?.name ?? "" };
      })
      .sort((a, b) => a.room_label.localeCompare(b.room_label) || a.bed_label.localeCompare(b.bed_label));
    return reply(200, free);
  }
  return false;
}

function nextDay(isoDate) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

/** New dates for a booking, with the same rules as public.booking_date_rules(). */
function changeDates(booking, { stay_length, arrival, departure }, me, reply) {
  const refuse = (hint) => reply(400, { code: "23514", hint, message: "Those dates cannot be used" });
  if (!["reserved", "checked_in"].includes(booking.status)) return refuse("stage");
  if (booking.status === "checked_in" && arrival !== booking.arrival) return refuse("stage");
  if (arrival !== booking.arrival && arrival < todayInIndia()) return refuse("past_date");
  if (booking.status === "checked_in" && departure !== booking.departure && departure !== null && departure <= todayInIndia()) {
    return refuse("past_date");
  }
  if (clash(booking.bed_id, arrival, departure, booking.id)) {
    return reply(409, { code: "23P01", message: "conflicting key value violates exclusion constraint" });
  }
  const before = { stay_length: booking.stay_length, arrival: booking.arrival, departure: booking.departure };
  const after = { stay_length, arrival, departure };
  const details = Object.fromEntries(
    Object.keys(after).filter((k) => before[k] !== after[k]).map((k) => [k, { from: before[k], to: after[k] }]),
  );
  Object.assign(booking, after);
  if (Object.keys(details).length) log(me, "changed", booking, details, "bookings");
  return reply(200, [{ id: booking.id }]);
}
