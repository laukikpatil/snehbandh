/** Digits only, e.g. "+91 98765 43210" becomes "919876543210". */
function digits(value: string): string {
  return value.replace(/\D/g, "");
}

/** Link that starts a phone call when tapped. */
export function telHref(phone: string): string {
  return `tel:+${digits(phone)}`;
}

/** Link that opens a WhatsApp chat, optionally with a message already typed. */
export function whatsappHref(phone: string, message?: string): string {
  const base = `https://wa.me/${digits(phone)}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

export function mailHref(email: string): string {
  return `mailto:${email.trim()}`;
}

/**
 * A visitor's number as typed, made ready for call and WhatsApp links. A
 * 10-digit Indian mobile number (or one written with a leading 0) gets the
 * country code 91; numbers that already have a country code are kept.
 */
export function visitorPhone(phone: string): string {
  const d = digits(phone);
  if (d.length === 10) return `+91${d}`;
  if (d.length === 11 && d.startsWith("0")) return `+91${d.slice(1)}`;
  return `+${d}`;
}
