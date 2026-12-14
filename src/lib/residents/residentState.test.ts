import { describe, expect, it } from "vitest";
import { summarise } from "./residentState";

const resident = { id: "r1", full_name: "Kamala Deshpande" };
const stay = (id: string, status: "reserved" | "checked_in", arrival: string, resident_id = "r1") => ({
  id,
  resident_id,
  bed_id: `bed-${id}`,
  arrival,
  departure: null,
  status,
});

describe("where a resident is now", () => {
  it("is staying when a stay is checked in, even with a later stay booked", () => {
    const s = summarise(resident, [stay("b2", "reserved", "2027-02-01"), stay("b1", "checked_in", "2026-12-01")]);
    expect(s).toEqual({ id: "r1", fullName: "Kamala Deshpande", state: "staying", stayId: "b1", bedId: "bed-b1" });
  });

  it("is coming with the earliest reserved stay, and past with none", () => {
    expect(summarise(resident, [stay("b3", "reserved", "2027-03-01"), stay("b2", "reserved", "2027-02-01")]).stayId).toBe("b2");
    expect(summarise(resident, [stay("x", "checked_in", "2026-12-01", "someone-else")]).state).toBe("past");
  });
});
