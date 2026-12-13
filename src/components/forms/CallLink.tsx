import { Missing } from "@/components/Placeholder";
import { telHref } from "@/lib/contactLinks";

/** The NGO's main phone number as a tap-to-call link, or a marked placeholder. */
export function CallLink({ phone, missingText }: { phone: string | null; missingText: string }) {
  if (!phone) return <Missing text={missingText} />;
  return (
    <a
      href={telHref(phone)}
      className="inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4"
    >
      {phone}
    </a>
  );
}
