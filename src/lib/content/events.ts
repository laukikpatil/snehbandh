// Events as visitors see them, and which are still to come. Pure functions,
// so the Events page and its tests share them.

import type { Photo } from "./siteContent";

export type PublicEvent = {
  id: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  /** "17:00", or null for an all-day event. */
  startTime: string | null;
  endTime: string | null;
  place: string;
  description: string;
  cancelled: boolean;
  photo: Photo | null;
};

/** How many past events the public page shows. */
export const PAST_EVENTS_SHOWN = 12;

/**
 * Splits events into those still to come (from today, soonest first) and
 * those that are over (most recent first, at most PAST_EVENTS_SHOWN).
 * Cancelled events are shown only while still to come, so visitors know.
 */
export function splitEvents(events: PublicEvent[], today: string): { upcoming: PublicEvent[]; past: PublicEvent[] } {
  const key = (e: PublicEvent) => `${e.date} ${e.startTime ?? ""}`;
  const upcoming = events.filter((e) => e.date >= today).sort((a, b) => key(a).localeCompare(key(b)));
  const past = events
    .filter((e) => e.date < today && !e.cancelled)
    .sort((a, b) => key(b).localeCompare(key(a)))
    .slice(0, PAST_EVENTS_SHOWN);
  return { upcoming, past };
}

/** Times from the database ("17:00:00") cut to hours and minutes. */
export function shortTime(time: string | null): string | null {
  return time ? time.slice(0, 5) : null;
}
