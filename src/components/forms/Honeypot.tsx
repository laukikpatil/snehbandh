import { HONEYPOT_FIELD } from "@/lib/forms/formState";

/**
 * A field people never see or reach with the keyboard. Automated spam
 * programs tend to fill in every field, which gives them away.
 */
export function Honeypot({ label }: { label: string }) {
  return (
    <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
      <label htmlFor="field-website">{label}</label>
      <input id="field-website" name={HONEYPOT_FIELD} type="text" tabIndex={-1} autoComplete="off" />
    </div>
  );
}
