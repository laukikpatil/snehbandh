/** Whole rupees in the Indian style, e.g. 150000 becomes "₹1,50,000". */
export function formatRupees(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}
