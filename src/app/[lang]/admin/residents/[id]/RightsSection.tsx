import Link from "next/link";
import type { Dictionary } from "@/i18n/dictionaries";
import { longDate } from "@/lib/dates";
import type { Resident } from "@/lib/residents/residentData";

const link = "inline-flex min-h-12 items-center font-semibold text-leaf underline underline-offset-4";

/** For super admins: a copy of the resident's data, and removing it. */
export function RightsSection({
  text,
  base,
  resident,
}: {
  text: Dictionary["admin"]["residents"]["rights"];
  base: string;
  resident: Resident;
}) {
  return (
    <section aria-labelledby="rights-heading" className="mt-8">
      <h2 id="rights-heading" className="text-2xl font-bold text-leaf-dark">
        {text.heading}
      </h2>
      <p className="mt-2">{text.intro}</p>
      <ul className="mt-2">
        <li>
          <Link href={`${base}/copy`} className={link}>
            {text.copy}
          </Link>
        </li>
        {resident.details_removed_on ? null : (
          <li>
            <Link href={`${base}/remove`} className={link}>
              {text.remove}
            </Link>
          </li>
        )}
      </ul>
    </section>
  );
}

/** Shown at the top of a resident whose details were removed. */
export function RemovedNote({ text, resident }: { text: Dictionary["admin"]["residents"]["rights"]; resident: Resident }) {
  if (!resident.details_removed_on || !resident.removal_reason) return null;
  return (
    <p className="mt-3 rounded-xl border-2 border-ink-soft bg-white p-4 font-semibold">
      {text.removedNote
        .replace("{date}", longDate(resident.details_removed_on))
        .replace("{reason}", text.reasons[resident.removal_reason])}
    </p>
  );
}
