import { describe, expect, it } from "vitest";
import { nights, parseGuest, parseStayDates } from "./bookingForm";

describe("stay dates", () => {
  it("accepts a short stay with a departure day after arrival", () => {
    expect(parseStayDates({ stayLength: "short", arrival: "2027-01-10", departure: "2027-01-15" })).toEqual({
      ok: true,
      value: { stayLength: "short", arrival: "2027-01-10", departure: "2027-01-15" },
    });
  });

  it("lets a long stay leave the departure day open", () => {
    expect(parseStayDates({ stayLength: "long", arrival: "2027-01-10", departure: "" })).toEqual({
      ok: true,
      value: { stayLength: "long", arrival: "2027-01-10", departure: null },
    });
  });

  it("refuses a day that is not on the calendar", () => {
    expect(parseStayDates({ stayLength: "short", arrival: "2027-02-30", departure: "2027-03-02" })).toEqual({
      ok: false,
      errors: { arrival: "dateInvalid" },
    });
  });

  it("explains each problem", () => {
    expect(parseStayDates({ stayLength: "short", arrival: "2027-01-10", departure: "" })).toEqual({
      ok: false,
      errors: { departure: "departureNeeded" },
    });
    expect(parseStayDates({ stayLength: "short", arrival: "2027-01-10", departure: "2027-01-10" })).toEqual({
      ok: false,
      errors: { departure: "departureAfterArrival" },
    });
    expect(parseStayDates({ stayLength: "", arrival: "10/01/2027", departure: "" })).toEqual({
      ok: false,
      errors: { stayLength: "choose", arrival: "dateInvalid" },
    });
  });

  it("counts nights", () => {
    expect(nights({ arrival: "2027-01-30", departure: "2027-02-02" })).toBe(3);
    expect(nights({ arrival: "2027-01-30", departure: null })).toBeNull();
  });
});

describe("guest", () => {
  it("needs a name, a phone number and a bed", () => {
    expect(parseGuest({ guestName: "", guestPhone: "123", bedId: "" })).toEqual({
      ok: false,
      errors: { guestName: "required", guestPhone: "phoneInvalid", bedId: "chooseBed" },
    });
    const bedId = "6f1c2b8e-4a5d-4e3f-9b2a-1c0d9e8f7a6b";
    expect(parseGuest({ guestName: " Kamala Deshpande ", guestPhone: "98765 43210", bedId })).toEqual({
      ok: true,
      value: { guestName: "Kamala Deshpande", guestPhone: "98765 43210", bedId },
    });
  });
});
