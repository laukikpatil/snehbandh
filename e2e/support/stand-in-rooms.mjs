// The rooms part of the Supabase stand-in (see stand-in-services.mjs). It
// keeps room types, rooms and beds following the same rules as the real
// database (supabase/migrations/*_rooms_and_beds.sql): the public can read
// shown room types, staff can see everything and change a room's status,
// and only super admins can add or change rooms.
import { randomUUID } from "node:crypto";
import { bedHasGuest } from "./stand-in-bookings.mjs";
import { activeStaff, isSuperAdmin, log, signedInEmail } from "./stand-in-auth.mjs";

export const roomTypes = [];
export const rooms = [];
export const beds = [];

const eq = (q, key) => q.get(key)?.replace(/^eq\./, "");
const denied = { code: "42501", message: "permission denied" };
const byOrder = (a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name);

function changes(before, change) {
  return Object.fromEntries(
    Object.entries(change)
      .filter(([key, value]) => before[key] !== value)
      .map(([key, value]) => [key, { from: before[key], to: value }]),
  );
}

const booked = { code: "23514", hint: "bed_booked", message: "A guest is booked" };
const roomHasGuest = (roomId) => beds.some((b) => b.room_id === roomId && bedHasGuest(b.id));

function setBeds(email, roomId, count) {
  for (let i = 1; i <= 6; i++) {
    const label = String.fromCharCode(64 + i);
    let bed = beds.find((b) => b.room_id === roomId && b.label === label);
    if (i <= count && !bed) {
      bed = { id: randomUUID(), room_id: roomId, label, active: true };
      beds.push(bed);
      log(email, "added", bed, { room_id: roomId, label, active: true }, "beds");
    } else if (bed && bed.active !== i <= count) {
      log(email, "changed", bed, { active: { from: bed.active, to: i <= count } }, "beds");
      bed.active = i <= count;
    }
  }
}

/** Handles a request if it is about rooms; returns false otherwise. */
export function handleRooms({ method, url, body, headers }, reply) {
  const address = new URL(url, "http://localhost");
  const path = address.pathname;
  const q = address.searchParams;
  const me = signedInEmail(headers);
  const staff = me && activeStaff(me);

  if (path === "/rest/v1/room_types") {
    if (method === "GET") {
      if (!me) {
        const shown = roomTypes.filter((t) => t.active && t.facility_id === eq(q, "facility_id")).sort(byOrder);
        return reply(200, shown.map(({ id, name, description, from_per_day, from_per_month }) => ({ id, name, description, from_per_day, from_per_month })));
      }
      if (!staff) return reply(200, []);
      return reply(200, [...roomTypes].sort((a, b) => Number(b.active) - Number(a.active) || byOrder(a, b)));
    }
    if (method === "POST") {
      if (!isSuperAdmin(me)) return reply(403, denied);
      const row = { id: randomUUID(), description: "", from_per_day: null, from_per_month: null, sort_order: 0, active: true, ...JSON.parse(body) };
      roomTypes.push(row);
      log(me, "added", row, { name: row.name, from_per_day: row.from_per_day, from_per_month: row.from_per_month, active: row.active }, "room_types");
      return reply(201);
    }
    if (method === "PATCH") {
      const type = roomTypes.find((t) => t.id === eq(q, "id"));
      if (!isSuperAdmin(me) || !type) return reply(200, []);
      const change = JSON.parse(body);
      const details = changes(type, change);
      Object.assign(type, change);
      if (Object.keys(details).length) log(me, "changed", type, details, "room_types");
      return reply(200, [{ id: type.id }]);
    }
  }

  if (path === "/rest/v1/rooms") {
    if (!me) return reply(401, denied);
    if (method === "GET") {
      if (!staff) return reply(200, []);
      const rows = rooms
        .filter((r) => r.facility_id === eq(q, "facility_id"))
        .sort((a, b) => Number(b.active) - Number(a.active) || a.label.localeCompare(b.label))
        .map((r) => ({ ...r, beds: beds.filter((b) => b.room_id === r.id).map(({ id, label, active }) => ({ id, label, active })) }));
      return reply(200, rows);
    }
    if (method === "PATCH") {
      const room = rooms.find((r) => r.id === eq(q, "id"));
      if (!staff || !room) return reply(200, []);
      const change = JSON.parse(body);
      if (!isSuperAdmin(me) && Object.keys(change).some((key) => key !== "status")) return reply(403, denied);
      if (change.status === "maintenance" && room.status === "available" && roomHasGuest(room.id)) return reply(400, booked);
      const details = changes(room, change);
      Object.assign(room, change);
      if (Object.keys(details).length) log(me, "changed", room, details, "rooms");
      return reply(200, [{ id: room.id }]);
    }
  }

  if (path === "/rest/v1/rpc/save_room" && method === "POST") {
    if (!me) return reply(401, denied);
    if (!isSuperAdmin(me)) return reply(403, { code: "42501", message: "Only super admins can change rooms" });
    const input = JSON.parse(body);
    const type = roomTypes.find((t) => t.id === input.p_room_type_id);
    if (!type || !(input.p_beds >= 1 && input.p_beds <= 6)) return reply(400, { code: "22023", message: "Bad room" });
    const clash = rooms.find((r) => r.facility_id === type.facility_id && r.label === input.p_label && r.id !== input.p_id);
    if (clash) return reply(409, { code: "23505", message: "duplicate key" });
    let room = rooms.find((r) => r.id === input.p_id);
    const dropping = room
      ? beds.filter((b) => b.room_id === room.id && b.active && (input.p_active === false || b.label.charCodeAt(0) - 64 > input.p_beds))
      : [];
    if (dropping.some((b) => bedHasGuest(b.id))) return reply(400, booked);
    const fields = { room_type_id: type.id, label: input.p_label, active: input.p_active ?? true };
    if (!room) {
      room = { id: randomUUID(), facility_id: type.facility_id, status: "available", ...fields };
      rooms.push(room);
      log(me, "added", room, { label: room.label, room_type_id: room.room_type_id, status: room.status, active: room.active }, "rooms");
    } else {
      const details = changes(room, fields);
      Object.assign(room, fields);
      if (Object.keys(details).length) log(me, "changed", room, details, "rooms");
    }
    setBeds(me, room.id, input.p_beds);
    return reply(200, room.id);
  }
  return false;
}
