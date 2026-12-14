import { describe, expect, it } from "vitest";
import { mailHref, telHref, visitorPhone, whatsappHref } from "./contactLinks";

describe("telHref", () => {
  it("removes spaces and punctuation so the phone can dial the number", () => {
    expect(telHref("+91 98765 43210")).toBe("tel:+919876543210");
    expect(telHref("+91-(20) 2545-0000")).toBe("tel:+912025450000");
  });
});

describe("whatsappHref", () => {
  it("builds a chat link from the number", () => {
    expect(whatsappHref("+91 98765 43210")).toBe("https://wa.me/919876543210");
  });

  it("pre-fills a message safely", () => {
    expect(whatsappHref("+91 98765 43210", "Hello & namaste")).toBe(
      "https://wa.me/919876543210?text=Hello%20%26%20namaste",
    );
  });
});

describe("mailHref", () => {
  it("builds an email link", () => {
    expect(mailHref(" hello@snehabandh.org ")).toBe("mailto:hello@snehabandh.org");
  });
});

describe("visitorPhone", () => {
  it("adds India's country code to 10-digit numbers and numbers starting with 0", () => {
    expect(visitorPhone("98765 43210")).toBe("+919876543210");
    expect(visitorPhone("098765-43210")).toBe("+919876543210");
  });

  it("keeps numbers that already have a country code", () => {
    expect(visitorPhone("+91 98765 43210")).toBe("+919876543210");
    expect(visitorPhone("+44 7700 900123")).toBe("+447700900123");
  });

  it("gives numbers that work in call and WhatsApp links", () => {
    expect(telHref(visitorPhone("98765 43210"))).toBe("tel:+919876543210");
    expect(whatsappHref(visitorPhone("98765 43210"))).toBe("https://wa.me/919876543210");
  });
});
