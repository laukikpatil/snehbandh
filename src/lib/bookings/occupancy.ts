import { addDays } from "@/lib/dates";

// Who is in which bed on which night: the occupancy calendar and the Today
// screen. A booking holds its bed every night from arrival up to the night
// before departure; cancelled and finished stays hold nothing.

export type BookingStatus = "reserved" | "checked_in" | "checked_out" | "cancelled";

export type StayRow = {
  id: string;
  bedId: string;
  guestName: string;
  arrival: string;
  departure: string | null;
  status: BookingStatus;
};

export type BedRow = { id: string; label: string; roomLabel: string; usable: boolean };

export const isLive = (status: BookingStatus) => status === "reserved" || status === "checked_in";

/** True when the stay holds its bed on the night of this date. */
export function holdsNight(stay: StayRow, date: string): boolean {
  return isLive(stay.status) && stay.arrival <= date && (stay.departure === null || date < stay.departure);
}

export type CalendarCell =
  | { kind: "free" }
  | { kind: "closed" }
  | { kind: "stay"; bookingId: string; guestName: string; status: BookingStatus; starts: boolean };

export type CalendarRow = { bed: BedRow; cells: CalendarCell[] };

/** Days shown across the top, starting from `start`. */
export function calendarDays(start: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDays(start, i));
}

/** One row per bed, one cell per night. */
export function buildCalendar(beds: BedRow[], stays: StayRow[], days: string[]): CalendarRow[] {
  return beds.map((bed) => ({
    bed,
    cells: days.map((date, i): CalendarCell => {
      const stay = stays.find((s) => s.bedId === bed.id && holdsNight(s, date));
      if (stay) {
        return {
          kind: "stay",
          bookingId: stay.id,
          guestName: stay.guestName,
          status: stay.status,
          starts: i === 0 || stay.arrival === date,
        };
      }
      return bed.usable ? { kind: "free" } : { kind: "closed" };
    }),
  }));
}

export type TodaySummary = {
  arrivals: StayRow[];
  departures: StayRow[];
  stayingTonight: number;
  freeTonight: number;
};

/** Today's arrivals and departures, and how many beds are taken and free tonight. */
export function summariseToday(beds: BedRow[], stays: StayRow[], today: string): TodaySummary {
  const usable = new Set(beds.filter((b) => b.usable).map((b) => b.id));
  const takenTonight = new Set(stays.filter((s) => holdsNight(s, today)).map((s) => s.bedId));
  return {
    arrivals: stays.filter((s) => s.status === "reserved" && s.arrival <= today && (s.departure === null || today < s.departure)),
    departures: stays.filter((s) => s.status === "checked_in" && s.departure !== null && s.departure <= today),
    stayingTonight: takenTonight.size,
    freeTonight: [...usable].filter((id) => !takenTonight.has(id)).length,
  };
}
