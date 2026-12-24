/* The filing evidence panel. Choosing a finding opens the filing's own text beside the report, glides to the cited
   page and marks the quote. Wide screens make room for it; smaller ones show it over the report. */
import { createContext, memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, ArrowDown, ArrowUp, BookOpenText, CheckCircle2, Copy, ExternalLink, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getFilingPages } from "@/lib/filing-pages.functions";
import { hasFilingView, locateQuote, quoteLink, type Block, type FilingPage, type Mark } from "@/lib/filing-view";
import { formatDate } from "@/lib/reports";
import type { Flag, Report, Severity } from "@/lib/report-types";

const WIDE = "(min-width: 1280px)";
const SEVERITY: Record<Severity, { label: string; pill: string; dot: string }> = {
  high: { label: "High risk", pill: "bg-bad/10 text-bad", dot: "bg-bad" },
  medium: { label: "Medium", pill: "bg-warn/15 text-grade-d", dot: "bg-warn" },
  low: { label: "Low", pill: "bg-brand/10 text-brand", dot: "bg-brand" },
  positive: { label: "Strength", pill: "bg-good/10 text-good", dot: "bg-good" },
};

type Evidence = { open: (flag: Flag, from?: HTMLElement | null) => void; selected: Flag | null; wide: boolean };
const EvidenceContext = createContext<Evidence | null>(null);
/** Null when the report has no filing text to show. */
export const useEvidence = () => useContext(EvidenceContext);

export function EvidenceProvider({ meta, flags, children }: { meta: Report["meta"]; flags: Flag[]; children: ReactNode }) {
  const [index, setIndex] = useState<number | null>(null);
  const [wide, setWide] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const anchor = useRef<{ el: HTMLElement; top: number } | null>(null);
  useEffect(() => {
    const media = window.matchMedia(WIDE);
    const update = () => setWide(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const docked = wide && index !== null;
  // The report narrows to make room. Keep the row that was clicked where it was on screen.
  useLayoutEffect(() => {
    if (docked) document.documentElement.dataset["evidence"] = "open";
    else delete document.documentElement.dataset["evidence"];
    const held = anchor.current;
    anchor.current = null;
    if (held?.el.isConnected) window.scrollBy({ top: held.el.getBoundingClientRect().top - held.top, behavior: "instant" });
    return () => { delete document.documentElement.dataset["evidence"]; };
  }, [docked]);
  const hold = (el: HTMLElement | null) => { anchor.current = el ? { el, top: el.getBoundingClientRect().top } : null; };
  const open = (flag: Flag, from?: HTMLElement | null) => {
    const i = flags.indexOf(flag);
    if (i < 0) return;
    opener.current = from ?? null;
    if (index === null) hold(from ?? null);
    setIndex(i);
  };
  const close = () => {
    const el = opener.current;
    if (el?.isConnected) {
      const { top } = el.getBoundingClientRect();
      if (wide && top > 0 && top < window.innerHeight) hold(el);
      el.focus({ preventScroll: true });
    }
    setIndex(null);
  };
  const selected = index === null ? null : (flags[index] ?? null);
  if (!hasFilingView(meta)) return <>{children}</>;
  const body = selected && <Panel meta={meta} flags={flags} index={flags.indexOf(selected)} onSelect={setIndex} onClose={close} />;
  return (
    <EvidenceContext.Provider value={{ open, selected, wide }}>
      {children}
      {body && (wide
        ? <aside aria-label="Filing evidence" onKeyDown={(e) => { if (e.key === "Escape") close(); }}
            className="print-hidden fixed bottom-0 right-0 z-30 w-[var(--evidence-width)] border-l bg-card shadow-elevated animate-in slide-in-from-right-8 fade-in-0 duration-300 top-[var(--report-nav-height)]">{body}</aside>
        : <Dialog.Root open onOpenChange={(next) => { if (!next) close(); }}>
            <Dialog.Portal>
              <Dialog.Overlay className="print-hidden fixed inset-0 z-50 bg-navy/60 animate-in fade-in-0" />
              <Dialog.Content aria-describedby={undefined} onCloseAutoFocus={(e) => { e.preventDefault(); opener.current?.focus({ preventScroll: true }); }}
                className="print-hidden fixed inset-y-0 right-0 z-50 w-full max-w-[600px] bg-card shadow-elevated outline-none animate-in slide-in-from-right-8 fade-in-0 duration-300">
                <Dialog.Title className="sr-only">Filing evidence</Dialog.Title>{body}
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>)}
    </EvidenceContext.Provider>
  );
}

export function ShowInFilingButton({ flag }: { flag: Flag }) {
  const evidence = useEvidence();
  if (!evidence) return null;
  return <Button size="sm" variant="outline" className="print-hidden" onClick={(e) => evidence.open(flag, e.currentTarget)}><BookOpenText className="h-3.5 w-3.5" />Show in filing</Button>;
}

function Panel({ meta, flags, index, onSelect, onClose }: { meta: Report["meta"]; flags: Flag[]; index: number; onSelect: (i: number) => void; onClose: () => void }) {
  const flag = flags[index]!;
  const load = useServerFn(getFilingPages);
  const filing = useQuery({
    queryKey: ["filing-pages", meta.ticker, meta.url],
    queryFn: () => load({ data: { ticker: meta.ticker } }),
    staleTime: Infinity,
    retry: 1,
  });
  const pages = filing.data?.pages;
  const marks = useMemo(() => (pages ? flags.map((f) => locateQuote(pages, f.evidence_quote, f.page)) : []), [pages, flags]);
  const [page, setPage] = useState(flag.page);
  const move = (step: number) => onSelect((index + step + flags.length) % flags.length);
  const found = marks[index]?.[0]?.page;
  const link = quoteLink(meta.url, flag.evidence_quote);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`“${flag.evidence_quote}” (${meta.company}, ${meta.form} filed ${formatDate(meta.filing_date)}, page ${found ?? flag.page}) ${meta.url}`);
      toast.success("Quote and source copied");
    } catch { toast.error("Copy unavailable in this browser."); }
  };
  const icon = "grid h-11 w-11 place-items-center rounded-md hover:bg-muted";
  const severity = SEVERITY[flag.severity];
  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b py-1 pl-4 pr-1.5">
        <p className="min-w-0 text-sm text-muted-foreground">Page <span className="font-semibold tabular-nums text-foreground">{page}</span> of {pages?.length ?? meta.pages}</p>
        <div className="flex shrink-0">
          <button type="button" className={icon} onClick={() => move(-1)} aria-label="Previous finding"><ArrowUp className="h-4 w-4" /></button>
          <button type="button" className={icon} onClick={() => move(1)} aria-label="Next finding"><ArrowDown className="h-4 w-4" /></button>
          <button type="button" className={icon} onClick={onClose} aria-label="Close filing"><X className="h-4 w-4" /></button>
        </div>
      </div>
      {pages
        ? <Viewer pages={pages} flags={flags} marks={marks} index={index} onSelect={onSelect} onPage={setPage} />
        : <div className="grid min-h-0 flex-1 place-items-center overflow-y-auto bg-muted/50 p-6 text-center text-sm text-muted-foreground">
            {filing.isError
              ? <div><p>The filing text could not be loaded. The quote below is saved with the report.</p><Button size="sm" variant="outline" className="mt-3" onClick={() => void filing.refetch()}>Try again</Button></div>
              : <p role="status" className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Opening the filing…</p>}
          </div>}
      <div aria-live="polite" className="max-h-[38%] shrink-0 overflow-y-auto border-t px-4 py-3.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
          <span className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${severity.pill}`}>{severity.label}</span>
          <span>{flag.category}</span>
          {flag.verified
            ? <span className="inline-flex items-center gap-1 font-medium text-good"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden />Quote verified, page {found ?? flag.page}</span>
            : <span className="inline-flex items-center gap-1 font-medium text-grade-d"><AlertTriangle className="h-3.5 w-3.5" aria-hidden />Quote not found word for word, check page {flag.page}</span>}
        </div>
        <h3 className="mt-2 break-words font-semibold leading-snug">{flag.title}</h3>
        <p className="mt-1 break-words text-sm leading-relaxed text-foreground/80">{flag.explanation}</p>
        {!pages && <blockquote className="mt-2 break-words border-l-2 border-brand/40 pl-3 text-sm italic">“{flag.evidence_quote}”</blockquote>}
        {pages && !found && <p className="mt-2 text-sm text-muted-foreground">This quote could not be marked in the text above.</p>}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2 border-t px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
        <Button asChild size="sm"><a href={link} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-3.5 w-3.5" />Open in SEC filing</a></Button>
        <Button size="sm" variant="outline" onClick={() => void copy()}><Copy className="h-3.5 w-3.5" />Copy quote and source</Button>
      </div>
    </div>
  );
}

function Viewer({ pages, flags, marks, index, onSelect, onPage }: { pages: FilingPage[]; flags: Flag[]; marks: Mark[][]; index: number; onSelect: (i: number) => void; onPage: (n: number) => void }) {
  const box = useRef<HTMLDivElement>(null), frame = useRef(0);
  const [arrived, setArrived] = useState(false);
  const [rail, setRail] = useState<{ tops: number[]; at: number; size: number }>({ tops: [], at: 0, size: 0 });
  const active = marks[index] ?? [];
  const activePage = active[0]?.page ?? flags[index]?.page ?? 1;

  const track = useCallback(() => {
    const el = box.current;
    if (!el) return;
    const sheets = el.querySelectorAll<HTMLElement>("[data-page]");
    const middle = el.scrollTop + el.clientHeight / 2;
    let low = 0, high = sheets.length - 1;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if ((sheets[mid]?.offsetTop ?? 0) <= middle) low = mid; else high = mid - 1;
    }
    onPage(low + 1);
    setRail((r) => ({ ...r, at: el.scrollTop / el.scrollHeight, size: el.clientHeight / el.scrollHeight }));
  }, [onPage]);

  // Markers sit where the findings really are, because filing pages differ in length.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const tops = flags.map((f, i) => {
        const sheet = el.querySelector<HTMLElement>(`[data-page="${marks[i]?.[0]?.page ?? f.page}"]`);
        return sheet ? (sheet.offsetTop + sheet.offsetHeight / 2) / el.scrollHeight : -1;
      });
      setRail((r) => ({ ...r, tops }));
      track();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [flags, marks, track]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const target = el.querySelector<HTMLElement>(`[data-finding~="${index}"]`) ?? el.querySelector<HTMLElement>(`[data-page="${activePage}"]`);
    if (!target) return;
    const top = target.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop;
    const from = el.scrollTop;
    const to = Math.max(0, Math.min(el.scrollHeight - el.clientHeight, target.dataset["page"] ? top : top - el.clientHeight * 0.35));
    cancelAnimationFrame(frame.current);
    setArrived(false);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || Math.abs(to - from) < 2) {
      el.scrollTop = to;
      setArrived(true);
      return;
    }
    // Longer trips take a little longer, never more than about a second.
    const time = Math.min(1100, 420 + Math.abs(to - from) / 40), start = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - start) / time));
      el.scrollTop = from + (to - from) * (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
      if (k < 1) frame.current = requestAnimationFrame(step);
      else setArrived(true);
    };
    frame.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame.current);
  }, [index, activePage, pages]);

  // The reader can take over at any time.
  const stop = () => { cancelAnimationFrame(frame.current); setArrived(true); };
  const byPage = useMemo(() => {
    const out = new Map<number, (Mark & { finding: number })[]>();
    marks.forEach((list, finding) => list.forEach((m) => out.set(m.page, [...(out.get(m.page) ?? []), { ...m, finding }])));
    return out;
  }, [marks]);
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_28px] bg-muted/60">
      <div ref={box} onScroll={track} onWheel={stop} onTouchStart={stop} onPointerDown={stop} onKeyDown={stop} tabIndex={0} role="region" aria-label="Filing text"
        className="relative overflow-y-auto overscroll-contain py-2 pl-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">
        {pages.map((p, i) => <Sheet key={i} number={i + 1} blocks={p} marks={byPage.get(i + 1)} active={active.some((m) => m.page === i + 1) ? index : -1} arrived={arrived} />)}
      </div>
      <div className="relative my-3" aria-hidden>
        <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 rounded bg-border" />
        <span className="absolute left-1/2 w-1 -translate-x-1/2 rounded bg-foreground/50" style={{ top: `${rail.at * 100}%`, height: `max(12px, ${rail.size * 100}%)` }} />
        {rail.tops.map((top, i) => top >= 0 && <button key={i} type="button" tabIndex={-1} onClick={() => onSelect(i)} title={flags[i]?.title}
          className="absolute left-1/2 grid h-3.5 w-6 -translate-x-1/2 -translate-y-1/2 place-items-center" style={{ top: `${top * 100}%` }}>
          <i className={`rounded-full ${flags[i] ? SEVERITY[flags[i].severity].dot : ""} ${i === index ? "h-1.5 w-5" : "h-1 w-3"}`} />
        </button>)}
      </div>
    </div>
  );
}

type SheetMark = Mark & { finding: number };
const Sheet = memo(function Sheet({ number, blocks, marks, active, arrived }: { number: number; blocks: FilingPage; marks: SheetMark[] | undefined; active: number; arrived: boolean }) {
  const text = (value: string, block: number, cell: number) => {
    const here = (marks ?? []).filter((m) => m.block === block && m.cell === cell);
    // Two findings can cite overlapping words, so only the chosen one is painted.
    const shown = here.find((m) => m.finding === active);
    const anchors = here.map((m) => m.finding).join(" ") || undefined;
    if (!shown) return <span data-finding={anchors}>{value}</span>;
    return <span data-finding={anchors}>{value.slice(0, shown.start)}<mark className={`rounded-sm box-decoration-clone py-0.5 text-foreground transition-colors duration-500 ${arrived ? "bg-brand/25" : "bg-transparent"}`}>{value.slice(shown.start, shown.end)}</mark>{value.slice(shown.end)}</span>;
  };
  const line = (b: Block, i: number) => typeof b === "string"
    ? <p key={i} className={b.length < 90 && !/[.;:,]$/.test(b) ? "font-medium text-foreground" : ""}>{text(b, i, 0)}</p>
    : <div key={i} className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 border-b border-border/60 pb-1 tabular-nums">{b.map((c, k) => <span key={k} className={`min-w-0 max-w-full ${k ? "" : "flex-[1_1_40%]"}`}>{text(c, i, k)}</span>)}</div>;
  return (
    <div data-page={number} className="mb-2 rounded border bg-card px-4 py-4 text-[13px] leading-relaxed text-foreground/75 [overflow-wrap:anywhere] sm:px-5">
      {blocks.length ? <div className="space-y-2">{blocks.map(line)}</div> : <p className="text-xs text-muted-foreground">This page was not part of the analysis. Open the SEC filing to read it.</p>}
      <p className="mt-3 text-center text-xs tabular-nums text-muted-foreground">{number}</p>
    </div>
  );
});
