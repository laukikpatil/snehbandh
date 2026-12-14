import { organisation } from "@/content/organisation";
import type { Dictionary } from "@/i18n/dictionaries";
import { plainDate } from "@/lib/dates";
import { formatRupees, rupeesInWords } from "@/lib/money";
import type { Receipt } from "@/lib/payments/paymentData";

type Props = {
  dict: Dictionary;
  receipt: Receipt;
  guestName: string | null;
  stay: string;
};

/** The receipt itself, laid out to be saved as a PDF or printed on one page. */
export function ReceiptCard({ dict, receipt, guestName, stay }: Props) {
  const text = dict.admin.receipt;
  const methods = dict.admin.payments.methods;
  const missing = dict.placeholder.toBeAdded;
  const rows = [
    { label: text.receivedFrom, value: receipt.payer_name },
    { label: text.amount, value: formatRupees(receipt.amount) },
    { label: text.inWords, value: rupeesInWords(receipt.amount) },
    { label: text.paidBy, value: methods[receipt.method] },
    ...(receipt.reference ? [{ label: text.reference, value: receipt.reference }] : []),
    { label: text.paidOn, value: plainDate(receipt.paid_on) },
    { label: text.for, value: receipt.covers ? `${receipt.covers}. ${stay}` : stay },
    ...(guestName && guestName !== receipt.payer_name ? [{ label: text.guest, value: guestName }] : []),
  ];
  const cancelled = receipt.status === "cancelled";

  return (
    <article
      aria-label={`${text.title} ${receipt.receipt_number}`}
      className="relative mt-6 rounded-xl border-2 border-ink-soft bg-white p-5 text-ink print:mt-0 print:border-0 print:p-0"
    >
      <header className="border-b-2 border-sand pb-4 text-center">
        <p className="text-2xl font-bold text-leaf-dark">{dict.site.name}</p>
        <p className="font-semibold">
          {organisation.legalName ?? (
            <span className="rounded border-2 border-dashed border-saffron px-1">{text.legalNamePlaceholder}</span>
          )}
        </p>
        <p>{dict.address.lines.join(", ")}</p>
        <p>
          {text.registration.replace("{value}", organisation.registrationNumber ?? missing)} ·{" "}
          {text.pan.replace("{value}", organisation.pan ?? missing)}
        </p>
      </header>
      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-2xl font-bold">{text.title}</h2>
        {cancelled ? (
          <p className="rounded border-4 border-ink px-3 py-1 text-xl font-bold tracking-widest">{text.cancelled}</p>
        ) : null}
      </div>
      <dl className="mt-2 grid gap-x-4 sm:grid-cols-2">
        <div className="flex gap-2">
          <dt className="font-semibold">{text.number}:</dt>
          <dd>{receipt.receipt_number}</dd>
        </div>
        <div className="flex gap-2 sm:justify-end">
          <dt className="font-semibold">{text.date}:</dt>
          <dd>{plainDate(receipt.issued_on)}</dd>
        </div>
      </dl>
      <dl className="mt-4 divide-y divide-sand border-y-2 border-sand">
        {rows.map((row) => (
          <div key={row.label} className="grid gap-1 py-2 sm:grid-cols-3">
            <dt className="font-semibold">{row.label}</dt>
            <dd className="break-words sm:col-span-2">{row.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-sm">{text.notDonation}</p>
      <p className="mt-12 text-right">
        <span className="inline-block border-t-2 border-ink pt-1 font-semibold">{text.signatory}</span>
      </p>
    </article>
  );
}
