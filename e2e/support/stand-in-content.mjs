// The website content part of the Supabase stand-in (see
// stand-in-services.mjs): page text, questions, team, events, photos and the photo
// storage bucket. It follows the same rules as the real database
// (supabase/migrations/*_website_content.sql): visitors read what is shown,
// only active staff change it, nothing is deleted.
import { randomUUID } from "node:crypto";
import { activeStaff, log, signedInEmail } from "./stand-in-auth.mjs";

const tables = { site_text: [], faq_items: [], team_members: [], events: [], photos: [] };
const files = new Map();
const eq = (q, name) => q.get(name)?.replace(/^eq\./, "");
const order = (a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at);
const byDate = (a, b) => a.event_date.localeCompare(b.event_date) || (a.start_time ?? "").localeCompare(b.start_time ?? "");
const sorting = { site_text: () => 0, events: byDate };

/** Handles a request about website content or photo files; returns false otherwise. */
export function handleContent({ method, url, body, raw, headers }, reply, send) {
  const address = new URL(url, "http://localhost");
  const path = address.pathname;
  const q = address.searchParams;
  const me = signedInEmail(headers);
  const staff = me ? activeStaff(me) : null;

  const file = path.match(/^\/storage\/v1\/object\/(public\/)?photos\/([\w.-]+)$/);
  if (file) {
    const [, isPublic, name] = file;
    if (method === "GET" && isPublic) {
      const bytes = files.get(name);
      if (!bytes) return reply(404, { message: "not found" });
      send(200, { "Content-Type": "image/jpeg" }, bytes);
      return;
    }
    if (method === "POST" && !isPublic) {
      if (!staff) return reply(403, { statusCode: "403", message: "new row violates row-level security policy" });
      if (files.has(name)) return reply(409, { message: "The resource already exists" });
      files.set(name, raw);
      return reply(200, { Key: `photos/${name}` });
    }
    return reply(400, { message: "unsupported" });
  }

  const table = path.match(/^\/rest\/v1\/(site_text|faq_items|team_members|events|photos)$/)?.[1];
  if (!table) return false;
  const rows = tables[table];

  if (method === "GET") {
    const key = eq(q, "key");
    const id = eq(q, "id");
    const shown = rows
      .filter((r) => (!key || r.key === key) && (!id || r.id === id))
      .filter((r) => table === "site_text" || staff || r.active)
      .sort(sorting[table] ?? order);
    return reply(200, shown);
  }
  if (!staff) return reply(403, { code: "42501", message: "new row violates row-level security policy" });

  if (method === "POST") {
    const input = JSON.parse(body);
    const added = (Array.isArray(input) ? input : [input]).map((row) => ({
      id: randomUUID(),
      created_at: new Date().toISOString(),
      ...(table === "events" ? { cancelled: false } : { sort_order: 0 }),
      ...(table === "photos" ? { event_id: null } : {}),
      active: true,
      ...row,
      ...(table === "photos" ? { created_by: me } : {}),
    }));
    if (table === "site_text" && added.some((a) => rows.some((r) => r.key === a.key))) {
      return reply(409, { code: "23505", message: "duplicate key" });
    }
    for (const row of added) {
      rows.push(row);
      log(me, "added", row, Object.fromEntries(Object.entries(row).filter(([k]) => !["id", "created_at"].includes(k))), table);
    }
    return reply(201, added.map((a) => ({ id: a.id })));
  }

  if (method === "PATCH") {
    const key = eq(q, "key");
    const id = eq(q, "id");
    const changes = JSON.parse(body);
    const matched = rows.filter((r) => (key ? r.key === key : r.id === id));
    for (const row of matched) {
      const details = {};
      for (const [field, value] of Object.entries(changes)) {
        if (row[field] !== value) details[field] = { from: row[field] ?? null, to: value };
      }
      Object.assign(row, changes);
      if (Object.keys(details).length) log(me, "changed", row, details, table);
    }
    return reply(200, matched.map((r) => ({ id: r.id, key: r.key })));
  }
  return reply(405, { message: "not allowed" });
}
