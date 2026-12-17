import { describe, expect, it } from "vitest";
import type { Organisation } from "@/content/organisation";
import { buildSiteContent, paragraphs, type ContentRows } from "./siteContent";

const organisation: Organisation = {
  facilityId: "kagal",
  phones: [],
  whatsapp: null,
  email: "info@snehabandh.org",
  legalName: null,
  pan: null,
  registrationNumber: null,
  eightyG: null,
  twelveA: null,
};
const url = (path: string) => `https://photos.example/${path}`;
const photo = (id: string, place: "home" | "gallery" | "room" | "team", extra: Partial<ContentRows["photos"][number]> = {}) => ({
  id,
  path: `${id}.jpg`,
  place,
  room_type_id: null,
  team_member_id: null,
  alt_text: `Photo ${id}`,
  sort_order: 0,
  ...extra,
});

describe("buildSiteContent", () => {
  it("falls back to placeholders when the database has nothing or cannot be reached", () => {
    for (const rows of [null, { text: [], faq: [], team: [], photos: [] }]) {
      expect(buildSiteContent(rows, organisation, url)).toEqual({
        phones: [],
        whatsapp: null,
        email: "info@snehabandh.org",
        text: {},
        faq: null,
        team: null,
        homePhoto: null,
        gallery: [],
        roomPhotos: {},
        events: [],
      });
    }
  });

  it("uses what staff entered, ignoring blank text", () => {
    const content = buildSiteContent(
      {
        text: [
          { key: "phone_main", value: "+91 98765 43210" },
          { key: "phone_other", value: "" },
          { key: "whatsapp", value: "+91 91234 56789" },
          { key: "about_story", value: "It began in 2020." },
          { key: "about_mission", value: "  " },
        ],
        faq: [
          { id: "b", question: "Second?", answer: "Yes.", sort_order: 2 },
          { id: "a", question: "First?", answer: "Yes.", sort_order: 1 },
        ],
        team: [{ id: "t1", name: "Nilima Patil", role: "Founder", sort_order: 0 }],
        photos: [],
      },
      organisation,
      url,
    );
    expect(content.phones).toEqual(["+91 98765 43210"]);
    expect(content.whatsapp).toBe("+91 91234 56789");
    expect(content.text).toEqual({ about_story: "It began in 2020." });
    expect(content.faq?.map((q) => q.question)).toEqual(["First?", "Second?"]);
    expect(content.team).toEqual([{ id: "t1", name: "Nilima Patil", role: "Founder", photo: null }]);
  });

  it("puts each photo in its place, in order, first one winning for a room or person", () => {
    const content = buildSiteContent(
      {
        text: [],
        faq: [],
        team: [{ id: "t1", name: "Nilima Patil", role: "Founder", sort_order: 0 }],
        photos: [
          photo("g2", "gallery", { sort_order: 2 }),
          photo("g1", "gallery", { sort_order: 1 }),
          photo("h1", "home"),
          photo("r1", "room", { room_type_id: "single" }),
          photo("r2", "room", { room_type_id: "single", sort_order: 5 }),
          photo("p1", "team", { team_member_id: "t1" }),
        ],
      },
      organisation,
      url,
    );
    expect(content.gallery.map((p) => p.src)).toEqual(["https://photos.example/g1.jpg", "https://photos.example/g2.jpg"]);
    expect(content.homePhoto).toEqual({ src: "https://photos.example/h1.jpg", alt: "Photo h1" });
    expect(content.roomPhotos.single?.src).toBe("https://photos.example/r1.jpg");
    expect(content.team?.[0].photo?.alt).toBe("Photo p1");
  });

  it("turns event rows into events with their photo and short times", () => {
    const content = buildSiteContent(
      {
        text: [],
        faq: [],
        team: [],
        photos: [photo("e1", "gallery", { place: "event", event_id: "ev1" } as Partial<ContentRows["photos"][number]>)],
        events: [
          {
            id: "ev1",
            title: "Diwali",
            event_date: "2026-11-08",
            start_time: "17:00:00",
            end_time: null,
            place: "Main hall",
            description: "Lamps.",
            cancelled: false,
          },
        ],
      },
      organisation,
      url,
    );
    expect(content.events).toEqual([
      {
        id: "ev1",
        title: "Diwali",
        date: "2026-11-08",
        startTime: "17:00",
        endTime: null,
        place: "Main hall",
        description: "Lamps.",
        cancelled: false,
        photo: { src: "https://photos.example/e1.jpg", alt: "Photo e1" },
      },
    ]);
  });
});

describe("paragraphs", () => {
  it("splits on blank lines", () => {
    expect(paragraphs("One.\nStill one.\n\n  Two.\n\n\n")).toEqual(["One.\nStill one.", "Two."]);
  });
});
