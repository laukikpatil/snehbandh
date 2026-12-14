import { describedBy, fieldId } from "./fieldIds";
import { FieldMessages } from "./FieldMessages";

/** A single tick box with a label and hint. Sends "yes" when ticked. */
export function CheckboxField({
  name,
  label,
  hint,
  defaultChecked,
}: {
  name: string;
  label: string;
  hint?: string;
  defaultChecked: boolean;
}) {
  return (
    <div>
      <label
        htmlFor={fieldId(name)}
        className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border-2 border-sand bg-white px-4 py-2"
      >
        <input
          id={fieldId(name)}
          type="checkbox"
          name={name}
          value="yes"
          defaultChecked={defaultChecked}
          aria-describedby={describedBy(name, hint)}
          className="h-6 w-6 shrink-0 accent-leaf"
        />
        <span className="text-lg font-semibold">{label}</span>
      </label>
      <FieldMessages name={name} hint={hint} />
    </div>
  );
}
