"use client";

import { createContext, use, type ReactNode } from "react";
import type { Dictionary } from "@/i18n/dictionaries";

type ProblemText = Dictionary["admin"]["problem"];

const ProblemTextContext = createContext<ProblemText | null>(null);

/** Gives the staff screens' error page its wording (error pages cannot load it themselves). */
export function AdminTextProvider({ problem, children }: { problem: ProblemText; children: ReactNode }) {
  return <ProblemTextContext value={problem}>{children}</ProblemTextContext>;
}

export function useProblemText(): ProblemText {
  const text = use(ProblemTextContext);
  if (!text) throw new Error("useProblemText must be used inside AdminTextProvider");
  return text;
}
