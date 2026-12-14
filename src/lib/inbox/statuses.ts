// The stages an enquiry or visit request moves through, and which buttons
// staff see at each stage. Staff can always move back, to put a mistake right.

export const enquiryStatuses = ["new", "reviewed", "approved", "declined"] as const;
export const visitStatuses = ["new", "confirmed", "visited", "cancelled"] as const;

export type EnquiryStatus = (typeof enquiryStatuses)[number];
export type VisitStatus = (typeof visitStatuses)[number];
export type InboxKind = "enquiry" | "visit";

/** Nothing goes back to "new": that only marks what nobody has looked at yet. */
export type EnquiryTarget = Exclude<EnquiryStatus, "new">;
export type VisitTarget = Exclude<VisitStatus, "new">;

/** Still needs someone's attention. */
export const openEnquiry: readonly EnquiryStatus[] = ["new", "reviewed"];
export const openVisit: readonly VisitStatus[] = ["new", "confirmed"];

const enquiryNext: Record<EnquiryStatus, readonly EnquiryTarget[]> = {
  new: ["reviewed", "approved", "declined"],
  reviewed: ["approved", "declined"],
  approved: ["reviewed"],
  declined: ["reviewed"],
};

const visitNext: Record<VisitStatus, readonly VisitTarget[]> = {
  new: ["confirmed", "cancelled"],
  confirmed: ["visited", "cancelled"],
  visited: ["confirmed"],
  cancelled: ["confirmed"],
};

export function nextEnquiryStatuses(status: EnquiryStatus): readonly EnquiryTarget[] {
  return enquiryNext[status];
}

export function nextVisitStatuses(status: VisitStatus): readonly VisitTarget[] {
  return visitNext[status];
}

export function isEnquiryStatus(value: string): value is EnquiryStatus {
  return (enquiryStatuses as readonly string[]).includes(value);
}

export function isVisitStatus(value: string): value is VisitStatus {
  return (visitStatuses as readonly string[]).includes(value);
}
