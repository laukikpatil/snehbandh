import { paragraphs } from "@/lib/content/siteContent";

/** Text that staff typed, with blank lines starting new paragraphs. */
export function Paragraphs({ text, className = "" }: { text: string; className?: string }) {
  return (
    <div className={`space-y-3 whitespace-pre-line ${className}`}>
      {paragraphs(text).map((p, i) => (
        <p key={i}>{p}</p>
      ))}
    </div>
  );
}
