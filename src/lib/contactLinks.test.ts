import { describe, expect, it } from "vitest";
import { mailHref, telHref, whatsappHref } from "./contactLinks";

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
