import { CallLink } from "@/components/forms/CallLink";
import { Missing } from "@/components/Placeholder";
import { siteContent } from "@/lib/content/publicContent";
import type { Dictionary } from "@/i18n/dictionaries";
import { whatsappHref } from "@/lib/contactLinks";

/** "Prefer to talk?" line with the phone and WhatsApp numbers, or marked placeholders. */
export async function HomeContact({ dict }: { dict: Dictionary }) {
  const { home, forms } = dict;
  const { phones, whatsapp } = await siteContent();
  return (
    <div className="mt-6">
      <p>{home.talk}</p>
      <div className="mt-1 flex flex-wrap items-center gap-x-6 gap-y-2">
        <CallLink phone={phones[0] ?? null} missingText={forms.phoneMissing} />
        {whatsapp ? (
          <a
            href={whatsappHref(whatsapp)}
            className="inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4"
          >
            {home.whatsapp}: {whatsapp}
          </a>
        ) : (
          <Missing text={forms.whatsappMissing} />
        )}
      </div>
    </div>
  );
}
