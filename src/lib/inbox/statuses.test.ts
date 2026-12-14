import { describe, expect, it } from "vitest";
import { isEnquiryStatus, isVisitStatus, nextEnquiryStatuses, nextVisitStatuses } from "./statuses";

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
