// The reports part of the Supabase stand-in (see stand-in-services.mjs).
// Like the real database (supabase/migrations/*_reports.sql), only super
// admins get a report. The numbers are a fixed sample: how they are added
// up is tested against the real database in src/lib/db/reportsAccess.test.ts.
import { isSuperAdmin, signedInEmail } from "./stand-in-auth.mjs";

const addMonths = (month, n) => {
  const [y, m] = month.split("-").map(Number);
  const i = y * 12 + (m - 1) + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
};

const sampleMonth = (month, i) => ({
  month,
  nights_available: 300,
  nights_short: 40 + i * 5,
  nights_long: 120 + i * 5,
  money_cash: 10000 + i * 1000,
  money_upi: 20000 + i * 2000,
  money_bank: 15000,
  money_online: i === 11 ? 4500 : 0,
  enquiries: 4 + (i % 3),
  enquiries_booked: 2,
  visits: 3,
  volunteers_new: i % 2,
  events_held: 1,
});

/** Handles a request for the monthly report; returns false otherwise. */
export function handleReports({ method, url, body, headers }, reply) {
  const path = new URL(url, "http://localhost").pathname;
  if (path !== "/rest/v1/rpc/monthly_report" || method !== "POST") return false;
  const me = signedInEmail(headers);
  if (!me || !isSuperAdmin(me)) return reply(403, { code: "42501", message: "Only super admins can read reports" });
  const last = JSON.parse(body).p_month.slice(0, 7);
  const months = Array.from({ length: 12 }, (_, i) => sampleMonth(addMonths(last, i - 11), i));
  return reply(200, { months, active_volunteers: 3 });
}
