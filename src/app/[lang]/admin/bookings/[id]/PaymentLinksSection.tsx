import Link from "next/link";
import type { Dictionary } from "@/i18n/dictionaries";
import { visitorPhone, whatsappHref } from "@/lib/contactLinks";
import { shortDate } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import type { PaymentLink } from "@/lib/payments/paymentLinks";
import { CancelLinkButton } from "../../payments/CancelLinkButton";

type Props = {
  lang: string;
  dict: Dictionary["admin"];
  booking: { id: string; guest_name: string; guest_phone: string | null; status: string };
  links: PaymentLink[];
  enabled: boolean;
};

const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";
const button =
  "inline-flex min-h-12 items-center justify-center rounded-lg bg-leaf px-5 text-lg font-semibold text-white hover:bg-leaf-dark";

/** Razorpay payment links for one booking: share, cancel, and what happened to each. */
export function PaymentLinksSection({ lang, dict, booking, links, enabled }: Props) {
  const text = dict.paymentLinks;
  return (
    <section aria-labelledby="links-heading" className="mt-8">
      <h2 id="links-heading" className="text-2xl font-bold text-leaf-dark">
        {text.heading}
      </h2>
      {!enabled ? <p className="mt-3 text-ink-soft">{text.off}</p> : null}
      {enabled && links.length === 0 ? <p className="mt-3 text-lg">{text.none}</p> : null}
      {links.length > 0 ? (
        <ul className="mt-3 space-y-3">
          {links.map((l) => {
            const amount = formatRupees(l.amount);
            const message = text.whatsappMessage
              .replace("{name}", booking.guest_name)
              .replace("{amount}", amount)
              .replace("{covers}", l.covers ?? text.yourStay)
              .replace("{url}", l.short_url ?? "");
            return (
              <li key={l.id} className="rounded-xl border-2 border-sand bg-white p-4">
                <p className="text-lg font-semibold">
                  {text.row.replace("{amount}", amount).replace("{status}", text.status[l.status])}
                </p>
                <p className="text-ink-soft">
                  {[l.covers, shortDate(l.created_at.slice(0, 10))].filter(Boolean).join(" · ")}
                </p>
                {l.status === "created" && l.short_url ? (
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    {booking.guest_phone ? (
                      <a href={whatsappHref(visitorPhone(booking.guest_phone), message)} className={button}>
                        {text.whatsapp}
                      </a>
                    ) : null}
                    <a href={l.short_url} className={link}>
                      {text.openLink.replace("{amount}", amount)}
                    </a>
                    <CancelLinkButton
                      lang={lang}
                      id={l.id}
                      label={text.cancel}
                      cancellingLabel={text.cancelling}
                      results={text.results}
                    />
                  </div>
                ) : null}
                {l.status === "paid" && l.payment_id ? (
                  <Link href={`/${lang}/admin/payments/${l.payment_id}`} className={link}>
                    {text.seeReceipt}
                  </Link>
                ) : null}
                {l.status === "needs_attention" ? (
                  <p className="mt-2 rounded-xl border-4 border-saffron bg-white p-3 font-semibold">
                    {text.needsAttention.replace("{reference}", l.paid_reference ?? "–")}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {enabled && booking.status !== "cancelled" ? (
        <p className="mt-4">
          <Link
            href={`/${lang}/admin/bookings/${booking.id}/payment-link`}
            className="inline-flex min-h-12 items-center justify-center rounded-lg border-2 border-leaf bg-white px-6 text-lg font-semibold text-leaf-dark hover:bg-sand"
          >
            {text.make}
          </Link>
        </p>
      ) : null}
    </section>
  );
}
