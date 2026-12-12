import { describedBy, optionId } from "./fieldIds";
import { FieldMessages } from "./FieldMessages";

export type Choice = { value: string; label: string; hint?: string };

type Props = {
  name: string;
  legend: string;
  options: Choice[];
  defaultValue?: string;
  error?: string;
  optionalText?: string;
};

/** A question with a few answers, shown as large tappable rows (radio buttons). */
export function ChoiceGroup({ name, legend, options, defaultValue, error, optionalText }: Props) {
  return (
    <fieldset aria-describedby={describedBy(name, undefined, error)}>
      <legend className="text-lg font-semibold">
        {legend} {optionalText ? <span className="font-normal text-ink-soft">{optionalText}</span> : null}
      </legend>
      <FieldMessages name={name} error={error} />
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {options.map((option) => (
          <label
            key={option.value}
            htmlFor={optionId(name, option.value)}
            className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border-2 border-sand bg-white px-4 py-2 has-checked:border-leaf has-checked:bg-sand"
          >
            <input
              id={optionId(name, option.value)}
              type="radio"
              name={name}
              value={option.value}
              defaultChecked={defaultValue === option.value}
              required={!optionalText}
              className="h-6 w-6 shrink-0 accent-leaf"
            />
            <span>
              <span className="block font-semibold">{option.label}</span>
              {option.hint ? <span className="block text-ink-soft">{option.hint}</span> : null}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
