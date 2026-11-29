import { franc } from "franc-min";

export function needsTranslation(text: string): boolean {
  if (/[^\p{Script=Latin}\p{N}\p{P}\p{Z}\p{S}\p{M}\s]/u.test(text)) return true;
  const language = franc(text, { minLength: 10 });
  return language !== "eng" && language !== "und";
}

/** Collect original evidence only; translations never enter verification. */
export function evidenceQuotes(report: unknown): string[] {
  const quotes = new Set<string>();
  const walk = (v: unknown) => {
    if (!v || typeof v !== "object") return;
    if ("evidence_quote" in v && typeof v.evidence_quote === "string" && v.evidence_quote.trim()) quotes.add(v.evidence_quote);
    for (const child of Object.values(v)) walk(child);
  };
  walk(report);
  return [...quotes];
}