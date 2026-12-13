import { errorId, hintId } from "./fieldIds";

/** The grey hint under a label and, when there is a problem, the error message. */
export function FieldMessages({ name, hint, error }: { name: string; hint?: string; error?: string }) {
  return (
    <>
      {hint ? (
        <p id={hintId(name)} className="text-ink-soft">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId(name)} className="mt-1 border-l-4 border-saffron pl-3 font-bold text-ink">
          <span aria-hidden="true">⚠ </span>
          {error}
        </p>
      ) : null}
    </>
  );
}
