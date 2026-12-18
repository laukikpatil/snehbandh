import { describe, expect, it } from "vitest";
import { formatPaise, formatRupees, rupeesInWords } from "./money";

describe("formatRupees", () => {
  it("groups digits the Indian way", () => {
    expect(formatRupees(800)).toBe("₹800");
    expect(formatRupees(8000)).toBe("₹8,000");
    expect(formatRupees(150000)).toBe("₹1,50,000");
  });

  it("shows whole rupees only", () => {
    expect(formatRupees(1499.6)).toBe("₹1,500");
  });

  it("puts the minus sign before the rupee sign, for an overdrawn account", () => {
    expect(formatRupees(-25000)).toBe("−₹25,000");
  });
});

describe("rupeesInWords", () => {
  it("writes small amounts", () => {
    expect(rupeesInWords(7)).toBe("Rupees Seven only");
    expect(rupeesInWords(15)).toBe("Rupees Fifteen only");
    expect(rupeesInWords(90)).toBe("Rupees Ninety only");
    expect(rupeesInWords(805)).toBe("Rupees Eight Hundred Five only");
  });

  it("uses thousands, lakhs and crores", () => {
    expect(rupeesInWords(12500)).toBe("Rupees Twelve Thousand Five Hundred only");
    expect(rupeesInWords(125000)).toBe("Rupees One Lakh Twenty Five Thousand only");
    expect(rupeesInWords(1000000)).toBe("Rupees Ten Lakh only");
    expect(rupeesInWords(23456789)).toBe(
      "Rupees Two Crore Thirty Four Lakh Fifty Six Thousand Seven Hundred Eighty Nine only",
    );
  });
});

describe("formatPaise", () => {
  it("shows paise only when there are some", () => {
    expect(formatPaise(1770)).toBe("₹17.70");
    expect(formatPaise(250000)).toBe("₹2,500");
    expect(formatPaise(-1234505)).toBe("−₹12,345.05");
  });
});
