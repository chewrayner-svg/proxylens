import { createContext, useContext, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { translateReportQuotes } from "@/lib/quote-translations.functions";
import { evidenceQuotes, needsTranslation } from "@/lib/quote-translations";
import { Button } from "@/components/ui/button";

const TranslationContext = createContext<{ translations: Record<string, string>; pending: boolean; error: boolean; retry: () => void }>({ translations: {}, pending: false, error: false, retry: () => {} });
export function QuoteTranslations({ report, reference, children }: { report: unknown; reference: { source: "public" | "private"; id: string }; children: ReactNode }) {
  const translate = useServerFn(translateReportQuotes);
  const query = useQuery({
    queryKey: ["quote-translations", reference.source, reference.id, evidenceQuotes(report)],
    queryFn: () => translate({ data: reference }),
    enabled: evidenceQuotes(report).some(needsTranslation),
    staleTime: Infinity,
    gcTime: reference.source === "private" ? 0 : 300000,
    retry: false,
  });
  return <TranslationContext.Provider value={{ translations: query.data ?? {}, pending: query.isFetching, error: query.isError, retry: () => { void query.refetch(); } }}>{children}</TranslationContext.Provider>;
}
export function QuoteTranslation({ text }: { text: string }) {
  const context = useContext(TranslationContext);
  const translation = context.translations[text];
  if (translation) return <p className="mt-2 text-xs not-italic leading-relaxed text-muted-foreground"><span className="font-semibold">Translation:</span> {translation}</p>;
  if (!needsTranslation(text)) return null;
  if (context.error) return <p className="mt-2 text-xs not-italic text-muted-foreground">Translation unavailable. <Button variant="link" size="sm" onClick={context.retry}>Retry translation</Button></p>;
  return context.pending ? <p className="mt-2 text-xs not-italic text-muted-foreground">Translation: translating…</p> : null;
}