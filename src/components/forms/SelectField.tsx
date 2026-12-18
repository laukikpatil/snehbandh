import { describedBy, fieldId } from "./fieldIds";
import { FieldMessages } from "./FieldMessages";

type Props = {
  name: string;
  label: string;
  options: { value: string; label: string }[];
  /** The first, empty choice, e.g. "Choose…". */
  placeholder: string;
  defaultValue?: string;
  hint?: string;
  error?: string;
};

/** A drop-down list, for choices too many to show as tappable rows. */
export function SelectField({ name, label, options, placeholder, defaultValue, hint, error }: Props) {
  return (
    <div>
      <label htmlFor={fieldId(name)} className="block text-lg font-semibold">
        {label}
      </label>
      <FieldMessages name={name} hint={hint} error={error} />
      <select
        id={fieldId(name)}
        name={name}
        defaultValue={defaultValue ?? ""}
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(name, hint, error)}
        className="mt-2 block min-h-12 w-full rounded-lg border-2 border-ink-soft bg-white px-3 py-2 text-lg aria-invalid:border-4 aria-invalid:border-saffron"
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
