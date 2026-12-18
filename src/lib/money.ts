/** Whole rupees in the Indian style, e.g. 150000 becomes "₹1,50,000", and -500 becomes "−₹500". */
export function formatRupees(amount: number): string {
  const n = Math.round(amount);
  return `${n < 0 ? "−" : ""}₹${Math.abs(n).toLocaleString("en-IN")}`;
}

/** An amount in paise, as banks show it: 1770 becomes "₹17.70", 250000 becomes "₹2,500". */
export function formatPaise(paise: number): string {
  const whole = Math.trunc(Math.abs(paise) / 100);
  const rest = Math.abs(paise) % 100;
  const sign = paise < 0 ? "−" : "";
  return `${sign}₹${whole.toLocaleString("en-IN")}${rest ? `.${String(rest).padStart(2, "0")}` : ""}`;
}

const ones = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
  "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function belowHundred(n: number): string {
  if (n < 20) return ones[n];
  return [tens[Math.floor(n / 10)], ones[n % 10]].filter(Boolean).join(" ");
}

function belowThousand(n: number): string {
  const hundreds = Math.floor(n / 100);
  return [hundreds ? `${ones[hundreds]} Hundred` : "", belowHundred(n % 100)].filter(Boolean).join(" ");
}

/**
 * Whole rupees in words, the Indian way, as printed on receipts:
 * 125000 becomes "Rupees One Lakh Twenty Five Thousand only".
 */
export function rupeesInWords(amount: number): string {
  let n = Math.round(amount);
  if (n === 0) return "Rupees Zero only";
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  n %= 10_000_000;
  const lakh = Math.floor(n / 100_000);
  n %= 100_000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  if (crore) parts.push(`${belowThousand(crore)} Crore`);
  if (lakh) parts.push(`${belowHundred(lakh)} Lakh`);
  if (thousand) parts.push(`${belowHundred(thousand)} Thousand`);
  if (n) parts.push(belowThousand(n));
  return `Rupees ${parts.join(" ")} only`;
}
