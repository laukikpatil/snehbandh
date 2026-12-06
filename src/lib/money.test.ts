import { describe, expect, it } from "vitest";
import { formatRupees } from "./money";

describe("formatRupees", () => {
  it("groups digits the Indian way", () => {
    expect(formatRupees(800)).toBe("₹800");
    expect(formatRupees(8000)).toBe("₹8,000");
    expect(formatRupees(150000)).toBe("₹1,50,000");
  });

  it("shows whole rupees only", () => {
    expect(formatRupees(1499.6)).toBe("₹1,500");
  });
});
