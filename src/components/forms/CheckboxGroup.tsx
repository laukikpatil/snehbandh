import type { Choice } from "./ChoiceGroup";
import { describedBy, optionId } from "./fieldIds";
import { FieldMessages } from "./FieldMessages";

type Props = {
  name: string;
  legend: string;
  hint?: string;
  options: Choice[];
  /** The values ticked before, e.g. after a failed attempt. */
  checked: readonly string[];
  error?: string;
};

/** A question where several answers can be ticked, shown as large tappable rows. */
export function CheckboxGroup({ name, legend, hint, options, checked, error }: Props) {
  return (
    <fieldset aria-describedby={describedBy(name, hint, error)}>
      <legend className="text-lg font-semibold">{legend}</legend>
      <FieldMessages name={name} hint={hint} error={error} />
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {options.map((option) => (
          <label
            key={option.value}
            htmlFor={optionId(name, option.value)}
            className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border-2 border-sand bg-white px-4 py-2 has-checked:border-leaf has-checked:bg-sand"
          >
            <input
              id={optionId(name, option.value)}
              type="checkbox"
              name={name}
              value={option.value}
              defaultChecked={checked.includes(option.value)}
              className="h-6 w-6 shrink-0 accent-leaf"
            />
            <span className="font-semibold">{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
