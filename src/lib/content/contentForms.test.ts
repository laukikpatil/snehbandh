import { describe, expect, it } from "vitest";
import { looksLikeJpeg, parseEvent, parseFaq, parseNewPhoto, parsePhoto, parseTeamMember } from "./contentForms";

const ROOM = "0b7a3c2e-4f1d-4c8a-9e2b-1a2b3c4d5e6f";

describe("parseFaq", () => {
  it("accepts a question and answer, keeping line breaks", () => {
    expect(parseFaq({ question: " Are meals included? ", answer: "Yes.\r\nThree a day.", sortOrder: "", active: "yes" })).toEqual({
      ok: true,
      value: { question: "Are meals included?", answer: "Yes.\nThree a day.", sortOrder: 0, active: true },
    });
  });

  it("explains missing, short and long text", () => {
    expect(parseFaq({ question: "", answer: "No", sortOrder: "1000" })).toEqual({
      ok: false,
      errors: { question: "required", answer: "textTooShort", sortOrder: "orderInvalid" },
    });
    expect(parseFaq({ question: "Why?", answer: "x".repeat(2001), sortOrder: "" })).toEqual({
      ok: false,
      errors: { answer: "tooLong" },
    });
  });
});

describe("parseTeamMember", () => {
  it("needs a name and a role; an unticked box hides them", () => {
    expect(parseTeamMember({ name: "Nilima Patil", role: "Founder", sortOrder: "2" })).toEqual({
      ok: true,
      value: { name: "Nilima Patil", role: "Founder", sortOrder: 2, active: false },
    });
    expect(parseTeamMember({ name: "N", role: "", sortOrder: "" })).toEqual({
      ok: false,
      errors: { name: "nameTooShort", role: "required" },
    });
  });
});

describe("photos", () => {
  it("needs a description of the photo for people who cannot see it", () => {
    expect(parsePhoto({ altText: "", sortOrder: "", active: "yes" })).toEqual({ ok: false, errors: { altText: "required" } });
  });

  it("works out where a new photo goes", () => {
    expect(parseNewPhoto({ altText: "The garden", where: "gallery" })).toEqual({
      ok: true,
      value: { altText: "The garden", place: "gallery", roomTypeId: null, teamMemberId: null, eventId: null },
    });
    expect(parseNewPhoto({ altText: "A twin room", where: `room:${ROOM}` })).toEqual({
      ok: true,
      value: { altText: "A twin room", place: "room", roomTypeId: ROOM, teamMemberId: null, eventId: null },
    });
    expect(parseNewPhoto({ altText: "", where: "room:not-an-id" })).toEqual({
      ok: false,
      errors: { altText: "required", where: "choose" },
    });
  });

  it("puts a photo on an event", () => {
    expect(parseNewPhoto({ altText: "Lamps in the hall", where: `event:${ROOM}` })).toEqual({
      ok: true,
      value: { altText: "Lamps in the hall", place: "event", roomTypeId: null, teamMemberId: null, eventId: ROOM },
    });
  });

  it("recognises a JPEG file by its first bytes", () => {
    expect(looksLikeJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(true);
    expect(looksLikeJpeg(new TextEncoder().encode("<svg>"))).toBe(false);
  });
});

describe("parseEvent", () => {
  const good = {
    title: " Diwali celebration ",
    date: "2026-11-08",
    startTime: "17:00",
    endTime: "19:30",
    place: "Main hall",
    description: "Lamps, sweets and music.",
    active: "yes",
  };

  it("accepts an event, with or without times", () => {
    expect(parseEvent(good)).toEqual({
      ok: true,
      value: {
        title: "Diwali celebration",
        date: "2026-11-08",
        startTime: "17:00",
        endTime: "19:30",
        place: "Main hall",
        description: "Lamps, sweets and music.",
        cancelled: false,
        active: true,
      },
    });
    const allDay = parseEvent({ ...good, startTime: "", endTime: "" });
    expect(allDay.ok && [allDay.value.startTime, allDay.value.endTime]).toEqual([null, null]);
  });

  it("explains impossible dates and times", () => {
    expect(parseEvent({ ...good, date: "2026-02-30", startTime: "25:00" })).toEqual({
      ok: false,
      errors: { date: "dateInvalid", startTime: "timeInvalid" },
    });
    expect(parseEvent({ ...good, startTime: "25:00" })).toEqual({ ok: false, errors: { startTime: "timeInvalid" } });
    expect(parseEvent({ ...good, startTime: "", endTime: "18:00" })).toEqual({ ok: false, errors: { startTime: "startNeeded" } });
    expect(parseEvent({ ...good, startTime: "18:00", endTime: "17:00" })).toEqual({ ok: false, errors: { endTime: "endAfterStart" } });
  });
});
