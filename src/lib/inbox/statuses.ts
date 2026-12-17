// The stages an enquiry, visit request or volunteer sign-up moves through, and which buttons
// staff see at each stage. Staff can always move back, to put a mistake right.

export const enquiryStatuses = ["new", "reviewed", "approved", "declined"] as const;
export const visitStatuses = ["new", "confirmed", "visited", "cancelled"] as const;
export const volunteerStatuses = ["new", "contacted", "active", "not_going_ahead"] as const;

export type EnquiryStatus = (typeof enquiryStatuses)[number];
export type VisitStatus = (typeof visitStatuses)[number];
export type VolunteerStatus = (typeof volunteerStatuses)[number];
export type InboxKind = "enquiry" | "visit" | "volunteer";

/** Nothing goes back to "new": that only marks what nobody has looked at yet. */
export type EnquiryTarget = Exclude<EnquiryStatus, "new">;
export type VisitTarget = Exclude<VisitStatus, "new">;
export type VolunteerTarget = Exclude<VolunteerStatus, "new">;

/** Still needs someone's attention. */
export const openEnquiry: readonly EnquiryStatus[] = ["new", "reviewed"];
export const openVisit: readonly VisitStatus[] = ["new", "confirmed"];
export const openVolunteer: readonly VolunteerStatus[] = ["new", "contacted"];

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

const volunteerNext: Record<VolunteerStatus, readonly VolunteerTarget[]> = {
  new: ["contacted", "active", "not_going_ahead"],
  contacted: ["active", "not_going_ahead"],
  active: ["contacted", "not_going_ahead"],
  not_going_ahead: ["contacted"],
};

export function nextVolunteerStatuses(status: VolunteerStatus): readonly VolunteerTarget[] {
  return volunteerNext[status];
}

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

export function isVolunteerStatus(value: string): value is VolunteerStatus {
  return (volunteerStatuses as readonly string[]).includes(value);
}
