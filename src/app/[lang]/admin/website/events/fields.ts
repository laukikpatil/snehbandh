import type { Dictionary } from "@/i18n/dictionaries";
import type { StoredEvent } from "@/lib/content/contentData";
import { shortTime } from "@/lib/content/events";
import type { ContentField } from "../ContentForm";

export function eventFields(dict: Dictionary["admin"]): ContentField[] {
  const text = dict.website.events;
  return [
    { name: "title", label: text.title, hint: text.titleHint },
    { name: "date", label: text.date, kind: "date" },
    { name: "startTime", label: text.startTime, hint: text.timeHint, optional: true, kind: "time" },
    { name: "endTime", label: text.endTime, optional: true, kind: "time" },
    { name: "place", label: text.place, hint: text.placeHint },
    { name: "description", label: text.description, hint: text.descriptionHint, kind: "long" },
    { name: "cancelled", label: text.cancelled, hint: text.cancelledHint, kind: "checkbox" },
    { name: "active", label: text.active, hint: text.activeHint, kind: "checkbox" },
  ];
}

/** A saved event as the form's starting values. */
export function eventStart(e: StoredEvent): Record<string, string> {
  return {
    title: e.title,
    date: e.event_date,
    startTime: shortTime(e.start_time) ?? "",
    endTime: shortTime(e.end_time) ?? "",
    place: e.place,
    description: e.description,
    cancelled: e.cancelled ? "yes" : "",
    active: e.active ? "yes" : "",
  };
}
