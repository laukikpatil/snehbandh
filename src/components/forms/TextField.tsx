import type { HTMLInputTypeAttribute } from "react";
import { describedBy, fieldId } from "./fieldIds";
import { FieldMessages } from "./FieldMessages";

type Props = {
  name: string;
  label: string;
  defaultValue?: string;
  hint?: string;
  error?: string;
  /** Text such as "(optional)" shown after the label of a field that can be left blank. */
  optionalText?: string;
  type?: HTMLInputTypeAttribute;
  multiline?: boolean;
  autoComplete?: string;
  inputMode?: "text" | "tel" | "numeric";
  min?: string;
  max?: string;
};

const boxClass =
  "mt-2 block w-full rounded-lg border-2 border-ink-soft bg-white px-3 py-2 text-lg aria-invalid:border-saffron aria-invalid:border-4";

export function TextField(props: Props) {
  const { name, label, hint, error, optionalText, multiline, ...input } = props;
  const shared = {
    id: fieldId(name),
    name,
    defaultValue: props.defaultValue,
    required: !optionalText,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy(name, hint, error),
    autoComplete: props.autoComplete,
  };
  return (
    <div>
      <label htmlFor={fieldId(name)} className="block text-lg font-semibold">
        {label} {optionalText ? <span className="font-normal text-ink-soft">{optionalText}</span> : null}
      </label>
      <FieldMessages name={name} hint={hint} error={error} />
      {multiline ? (
        <textarea {...shared} rows={4} className={boxClass} />
      ) : (
        <input
          {...shared}
          type={input.type ?? "text"}
          inputMode={input.inputMode}
          min={input.min}
          max={input.max}
          className={`${boxClass} min-h-12`}
        />
      )}
    </div>
  );
}
