import type { Dictionary } from "@/i18n/dictionaries";
import { longDate } from "@/lib/dates";

/** "Monday, 14 December 2026 to …", or "…, no departure day yet" for an open long stay. */
export function stayDates(
  text: Dictionary["admin"]["bookings"],
  booking: { arrival: string; departure: string | null },
): string {
  return booking.departure === null
    ? text.openEnded.replace("{arrival}", longDate(booking.arrival))
    : text.dates.replace("{arrival}", longDate(booking.arrival)).replace("{departure}", longDate(booking.departure));
}
