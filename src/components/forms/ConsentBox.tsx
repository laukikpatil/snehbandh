import { describedBy, fieldId } from "./fieldIds";
import { FieldMessages } from "./FieldMessages";

/** The tick box where the visitor agrees to be contacted. Sends "yes" when ticked. */
export function ConsentBox({
  label,
  error,
  defaultChecked,
}: {
  label: string;
  error?: string;
  defaultChecked: boolean;
}) {
  return (
    <div>
      <FieldMessages name="consent" error={error} />
      <label
        htmlFor={fieldId("consent")}
        className="mt-2 flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border-2 border-sand bg-white p-4"
      >
        <input
          id={fieldId("consent")}
          type="checkbox"
          name="consent"
          value="yes"
          required
          defaultChecked={defaultChecked}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy("consent", undefined, error)}
          className="mt-1 h-6 w-6 shrink-0 accent-leaf"
        />
        <span>{label}</span>
      </label>
    </div>
  );
}
