// Where a resident is now, worked out from their stays (bookings).

export type ResidentStay = {
  id: string;
  resident_id: string | null;
  bed_id: string;
  arrival: string;
  departure: string | null;
  status: "reserved" | "checked_in" | "checked_out" | "cancelled";
};

export type ResidentSummary = {
  id: string;
  fullName: string;
  /** Staying now (checked in), coming (a reserved stay), or neither. */
  state: "staying" | "coming" | "past";
  stayId: string | null;
  bedId: string | null;
};

/** Where a resident is now, from their stays: staying beats coming beats past. */
export function summarise(resident: { id: string; full_name: string }, stays: ResidentStay[]): ResidentSummary {
  const mine = stays.filter((s) => s.resident_id === resident.id);
  const staying = mine.find((s) => s.status === "checked_in");
  const coming = mine.filter((s) => s.status === "reserved").sort((a, b) => a.arrival.localeCompare(b.arrival))[0];
  const current = staying ?? coming;
  return {
    id: resident.id,
    fullName: resident.full_name,
    state: staying ? "staying" : coming ? "coming" : "past",
    stayId: current?.id ?? null,
    bedId: current?.bed_id ?? null,
  };
}
