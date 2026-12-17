import { describe, expect, it } from "vitest";
import {
  isEnquiryStatus,
  isVisitStatus,
  isVolunteerStatus,
  nextEnquiryStatuses,
  nextVisitStatuses,
  nextVolunteerStatuses,
} from "./statuses";

describe("enquiry stages", () => {
  it("a new enquiry can be marked reviewed, approved or declined", () => {
    expect(nextEnquiryStatuses("new")).toEqual(["reviewed", "approved", "declined"]);
  });

  it("a decided enquiry can be reopened, to put a mistake right", () => {
    expect(nextEnquiryStatuses("approved")).toEqual(["reviewed"]);
    expect(nextEnquiryStatuses("declined")).toEqual(["reviewed"]);
  });

  it("knows its own stages", () => {
    expect(isEnquiryStatus("declined")).toBe(true);
    expect(isEnquiryStatus("visited")).toBe(false);
  });
});

describe("visit stages", () => {
  it("a new visit is confirmed or cancelled, then marked visited", () => {
    expect(nextVisitStatuses("new")).toEqual(["confirmed", "cancelled"]);
    expect(nextVisitStatuses("confirmed")).toEqual(["visited", "cancelled"]);
  });

  it("a finished visit can be reopened", () => {
    expect(nextVisitStatuses("visited")).toEqual(["confirmed"]);
    expect(nextVisitStatuses("cancelled")).toEqual(["confirmed"]);
  });

  it("knows its own stages", () => {
    expect(isVisitStatus("visited")).toBe(true);
    expect(isVisitStatus("approved")).toBe(false);
  });
});

describe("volunteer stages", () => {
  it("a new sign-up is contacted, then becomes active or does not go ahead", () => {
    expect(nextVolunteerStatuses("new")).toEqual(["contacted", "active", "not_going_ahead"]);
    expect(nextVolunteerStatuses("contacted")).toEqual(["active", "not_going_ahead"]);
  });

  it("an active volunteer can stop, and a closed sign-up can be reopened", () => {
    expect(nextVolunteerStatuses("active")).toEqual(["contacted", "not_going_ahead"]);
    expect(nextVolunteerStatuses("not_going_ahead")).toEqual(["contacted"]);
  });

  it("knows its own stages", () => {
    expect(isVolunteerStatus("active")).toBe(true);
    expect(isVolunteerStatus("visited")).toBe(false);
  });
});
