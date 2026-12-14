import { describe, expect, it } from "vitest";
import { parseDeclineReason, parseNote } from "./noteForm";

describe("notes", () => {
  it("trims the note and refuses blank or very long ones", () => {
    expect(parseNote({ body: "  Called back, will visit Sunday " })).toEqual({ ok: true, body: "Called back, will visit Sunday" });
    expect(parseNote({ body: "   " })).toEqual({ ok: false, error: "required" });
    expect(parseNote({ body: "x".repeat(1001) })).toEqual({ ok: false, error: "tooLong" });
  });
});

describe("decline reason", () => {
  it("is optional, trimmed, and at most 300 letters", () => {
    expect(parseDeclineReason("")).toEqual({ ok: true, reason: null });
    expect(parseDeclineReason(" Needs nursing care ")).toEqual({ ok: true, reason: "Needs nursing care" });
    expect(parseDeclineReason("x".repeat(301))).toEqual({ ok: false, error: "tooLong" });
  });
});
