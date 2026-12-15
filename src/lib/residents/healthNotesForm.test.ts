import { describe, expect, it } from "vitest";
import { parseHealthNotes } from "./healthNotesForm";

const empty = { doctorName: "", doctorPhone: "", medicines: "", allergies: "", careNeeds: "" };

describe("health notes form", () => {
  it("allows every field to be left empty, saving nothing for them", () => {
    expect(parseHealthNotes(empty)).toEqual({
      ok: true,
      value: { doctorName: null, doctorPhone: null, medicines: null, allergies: null, careNeeds: null },
    });
  });

  it("keeps the notes as written, without spaces around them", () => {
    const parsed = parseHealthNotes({
      ...empty,
      doctorName: " Dr Patil ",
      doctorPhone: "98220 12345",
      medicines: "Metformin 500 mg\nmorning and night",
      allergies: "Penicillin",
    });
    expect(parsed).toMatchObject({
      ok: true,
      value: { doctorName: "Dr Patil", doctorPhone: "98220 12345", medicines: "Metformin 500 mg\nmorning and night" },
    });
  });

  it("explains a doctor's name that is too short, a wrong phone number and notes that are too long", () => {
    expect(
      parseHealthNotes({ ...empty, doctorName: "D", doctorPhone: "123", careNeeds: "x".repeat(2001), allergies: "x".repeat(1001) }),
    ).toEqual({
      ok: false,
      errors: { doctorName: "tooShort", doctorPhone: "phoneInvalid", careNeeds: "tooLong", allergies: "tooLong" },
    });
  });
});
