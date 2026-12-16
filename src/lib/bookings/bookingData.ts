import "server-only";
import { z } from "zod";
import { organisation } from "@/content/organisation";
import { listRooms } from "@/lib/rooms/roomData";
import { createStaffClient } from "@/lib/supabase/server";
import type { Guest, StayDates } from "./bookingForm";
import type { BedRow, BookingStatus, StayRow } from "./occupancy";

// Reading and changing bookings as the signed-in staff member. The database
// refuses double bookings and anything their role does not allow.

export type SaveResult = "saved" | "taken" | "bedUnusable" | "stage" | "tooEarly" | "pastDate" | "notAllowed" | "failed";

function saveResult(error: { code?: string; hint?: string | null; message?: string } | null): SaveResult {
  if (!error) return "saved";
  if (error.code === "23P01") return "taken"; // the no-double-booking rule
  if (error.hint === "bed_unusable") return "bedUnusable";
  if (error.hint === "stage") return "stage";
  if (error.hint === "too_early") return "tooEarly";
  if (error.hint === "past_date") return "pastDate";
  if (error.code === "42501") return "notAllowed";
  return "failed";
}

const bookingSchema = z.object({
  id: z.string(),
  bed_id: z.string(),
  enquiry_id: z.string().nullable(),
  guest_name: z.string(),
  /** Null once the resident's details were removed. */
  guest_phone: z.string().nullable(),
  stay_length: z.enum(["short", "long"]),
  arrival: z.string(),
  departure: z.string().nullable(),
  status: z.enum(["reserved", "checked_in", "checked_out", "cancelled"]),
  created_by: z.string(),
  resident_id: z.string().nullable(),
});

export type Booking = z.infer<typeof bookingSchema>;

const columns =
  "id, bed_id, enquiry_id, guest_name, guest_phone, stay_length, arrival, departure, status, created_by, resident_id";
const isId = (id: string) => z.uuid().safeParse(id).success;

export const toStay = (b: Booking): StayRow => ({
  id: b.id,
  bedId: b.bed_id,
  guestName: b.guest_name,
  arrival: b.arrival,
  departure: b.departure,
  status: b.status,
});

/**
 * Bookings that overlap [from, to): only live ones (reserved or staying)
 * unless `all` is set, so cancelled open-ended stays never crowd out
 * current ones.
 */
export async function listBookings(from: string, to: string, { all = false } = {}): Promise<Booking[]> {
  const supabase = await createStaffClient();
  let query = supabase
    .from("bookings")
    .select(columns)
    .eq("facility_id", organisation.facilityId)
    .lt("arrival", to)
    .or(`departure.is.null,departure.gt.${from}`);
  if (!all) query = query.in("status", ["reserved", "checked_in"]);
  const { data, error } = await query.order("arrival").limit(500);
  if (error) throw new Error(`Could not read bookings (${error.code})`);
  return z.array(bookingSchema).parse(data);
}

export async function getBooking(id: string): Promise<Booking | null> {
  if (!isId(id)) return null;
  const supabase = await createStaffClient();
  const { data, error } = await supabase.from("bookings").select(columns).eq("id", id).maybeSingle();
  if (error) throw new Error(`Could not read the booking (${error.code})`);
  return data ? bookingSchema.parse(data) : null;
}

/** Every bed, with whether it can take guests, for the calendar and Today. */
export async function listBeds(): Promise<(BedRow & { roomId: string })[]> {
  const rooms = await listRooms();
  return rooms.flatMap((room) =>
    room.beds
      .filter((bed) => bed.active && room.active)
      .map((bed) => ({
        id: bed.id,
        label: bed.label,
        roomId: room.id,
        roomLabel: room.label,
        usable: room.status === "available",
      })),
  );
}

const freeBedSchema = z.object({
  bed_id: z.string(),
  bed_label: z.string(),
  room_id: z.string(),
  room_label: z.string(),
  room_type: z.string(),
});

export type FreeBed = z.infer<typeof freeBedSchema>;

export async function freeBeds(dates: StayDates): Promise<FreeBed[]> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase.rpc("free_beds", {
    p_facility: organisation.facilityId,
    p_arrival: dates.arrival,
    p_departure: dates.departure,
  });
  if (error) throw new Error(`Could not find free beds (${error.code})`);
  return z.array(freeBedSchema).parse(data);
}

export async function createBooking(
  dates: StayDates,
  guest: Guest,
  enquiryId: string | null,
): Promise<{ result: SaveResult; id?: string }> {
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("bookings")
    .insert({
      facility_id: organisation.facilityId,
      bed_id: guest.bedId,
      enquiry_id: enquiryId && isId(enquiryId) ? enquiryId : null,
      guest_name: guest.guestName,
      guest_phone: guest.guestPhone,
      stay_length: dates.stayLength,
      arrival: dates.arrival,
      departure: dates.departure,
    })
    .select("id")
    .single();
  const result = saveResult(error);
  return result === "saved" && data ? { result, id: String(data.id) } : { result };
}

export async function setBookingStatus(id: string, status: Extract<BookingStatus, "checked_in" | "cancelled">): Promise<SaveResult> {
  if (!isId(id)) return "notAllowed";
  const supabase = await createStaffClient();
  const { data, error } = await supabase.from("bookings").update({ status }).eq("id", id).select("id");
  if (!error && (data ?? []).length === 0) return "notAllowed";
  return saveResult(error);
}

/** New dates for a reserved booking, or a new departure for a staying guest. */
export async function changeDates(id: string, dates: StayDates): Promise<SaveResult> {
  if (!isId(id)) return "notAllowed";
  const supabase = await createStaffClient();
  const { data, error } = await supabase
    .from("bookings")
    .update({ stay_length: dates.stayLength, arrival: dates.arrival, departure: dates.departure })
    .eq("id", id)
    .select("id");
  if (!error && (data ?? []).length === 0) return "notAllowed";
  return saveResult(error);
}

export async function checkOut(id: string, today: string): Promise<SaveResult> {
  if (!isId(id)) return "notAllowed";
  const supabase = await createStaffClient();
  const { error } = await supabase.rpc("check_out", { p_booking_id: id, p_today: today });
  return saveResult(error);
}
