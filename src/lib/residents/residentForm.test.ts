import { describe, expect, it } from "vitest";
import { parseContact, parseNewResident, parseResidentDetails } from "./residentForm";

const TODAY = "2026-12-15";
const base = { fullName: "Kamala Deshpande", phone: "", idType: "", idLast4: "", consent: "yes", consentDate: TODAY };

describe("resident details", () => {
  it("needs a name; phone and ID are optional", () => {
    expect(parseNewResident(base, TODAY)).toEqual({
      ok: true,
      value: { fullName: "Kamala Deshpande", phone: null, idType: null, idLast4: null, consentDate: TODAY },
    });
    expect(parseResidentDetails({ ...base, fullName: " " })).toEqual({ ok: false, errors: { fullName: "required" } });
  });

  it("keeps only the last 4 characters of an ID, with its type", () => {
    const ok = parseResidentDetails({ ...base, idType: "pan", idLast4: " 12 3f " });
    expect(ok.ok && ok.value).toMatchObject({ idType: "pan", idLast4: "123F" });
    expect(parseResidentDetails({ ...base, idType: "aadhaar", idLast4: "1234 5678 9012" })).toEqual({
      ok: false,
      errors: { idLast4: "idLast4Invalid" },
    });
    expect(parseResidentDetails({ ...base, idType: "aadhaar" })).toEqual({ ok: false, errors: { idLast4: "idLast4Needed" } });
    expect(parseResidentDetails({ ...base, idLast4: "1234" })).toEqual({ ok: false, errors: { idType: "idTypeNeeded" } });
    expect(parseResidentDetails({ ...base, idType: "ration_card", idLast4: "1234" })).toEqual({
      ok: false,
      errors: { idType: "choose" },
    });
  });

  it("checks a phone number when one is given", () => {
    expect(parseResidentDetails({ ...base, phone: "12345" })).toEqual({ ok: false, errors: { phone: "phoneInvalid" } });
  });
});

describe("consent for a new resident", () => {
  it("must be ticked, on a real date no later than today", () => {
    expect(parseNewResident({ ...base, consent: "" }, TODAY)).toEqual({ ok: false, errors: { consent: "consentNeeded" } });
    expect(parseNewResident({ ...base, consentDate: "2026-12-16" }, TODAY)).toEqual({
      ok: false,
      errors: { consentDate: "consentInFuture" },
    });
    expect(parseNewResident({ ...base, consentDate: "2026-02-30" }, TODAY)).toEqual({
      ok: false,
      errors: { consentDate: "dateInvalid" },
    });
  });

  it("reports every problem at once", () => {
    const result = parseNewResident({ ...base, fullName: "", consent: "" }, TODAY);
    expect(result).toEqual({ ok: false, errors: { fullName: "required", consent: "consentNeeded" } });
  });
});

describe("emergency contacts", () => {
  it("need a name, a relationship and a phone number", () => {
    expect(parseContact({ name: "Anil Deshpande", relationship: "Son", phone: "91234 56789" })).toEqual({
      ok: true,
      value: { name: "Anil Deshpande", relationship: "Son", phone: "91234 56789" },
    });
    expect(parseContact({ name: "", relationship: "S", phone: "1" })).toEqual({
      ok: false,
      errors: { name: "required", relationship: "tooShort", phone: "phoneInvalid" },
    });
  });
});
