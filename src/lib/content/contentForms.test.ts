import { describe, expect, it } from "vitest";
import { looksLikeJpeg, parseFaq, parseNewPhoto, parsePhoto, parseTeamMember } from "./contentForms";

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
      value: { altText: "The garden", place: "gallery", roomTypeId: null, teamMemberId: null },
    });
    expect(parseNewPhoto({ altText: "A twin room", where: `room:${ROOM}` })).toEqual({
      ok: true,
      value: { altText: "A twin room", place: "room", roomTypeId: ROOM, teamMemberId: null },
    });
    expect(parseNewPhoto({ altText: "", where: "room:not-an-id" })).toEqual({
      ok: false,
      errors: { altText: "required", where: "choose" },
    });
  });

  it("recognises a JPEG file by its first bytes", () => {
    expect(looksLikeJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(true);
    expect(looksLikeJpeg(new TextEncoder().encode("<svg>"))).toBe(false);
  });
});
