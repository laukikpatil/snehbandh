// Real-world facts about Snehabandh that are the same in every language.
// Anything still `null` (or an empty list) shows on the site as a clearly
// marked "to be added" placeholder. Fill a value in here and every page,
// the header and the footer pick it up.
export type Organisation = {
  /** Which facility enquiries belong to (matches the facilities table in the database). */
  facilityId: string;
  /** Phone numbers with country code, e.g. "+91 98765 43210". First is the main one. */
  phones: string[];
  /** WhatsApp number with country code, e.g. "+91 98765 43210". */
  whatsapp: string | null;
  email: string | null;
  /** The trust's legal name, as printed on receipts. */
  legalName: string | null;
  /** The trust's PAN, as printed on receipts. */
  pan: string | null;
  /** Trust or society registration number. */
  registrationNumber: string | null;
  /** 80G registration number (tax benefit for donors). */
  eightyG: string | null;
  /** 12A registration number (tax-exempt status). */
  twelveA: string | null;
};

export const organisation: Organisation = {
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
