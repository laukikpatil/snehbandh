import type { ReactNode } from "react";

// Marks content the owner has not supplied yet, so nothing invented is
// mistaken for fact. Remove the wrapper when the real content goes in.

/** A short "to be added" marker used in place of a missing value. */
export function Missing({ text }: { text: string }) {
  return (
    <span className="inline-block rounded border-2 border-dashed border-saffron bg-sand px-2 italic text-ink">
      {text}
    </span>
  );
}

/** A box around placeholder text, with a visible "Placeholder" tag. */
export function PlaceholderBlock({
  tag,
  children,
}: {
  tag: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border-2 border-dashed border-saffron bg-white p-4">
      <p className="mb-2 inline-block rounded bg-sand px-2 font-semibold text-ink">
        {tag}
      </p>
      {children}
    </div>
  );
}

/** A grey box standing in for a photograph or map. */
export function PlaceholderImage({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  return (
    <div
      className={`flex items-center justify-center rounded-xl border-2 border-dashed border-saffron bg-sand p-4 text-center italic text-ink ${className}`}
    >
      {text}
    </div>
  );
}
