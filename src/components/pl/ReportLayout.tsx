/* Building blocks for the simplified report page: a section rail (left on desktop, a sticky bar on smaller
   screens), foldable "Full analysis" groups, and helpers that open a fold before jumping to something inside it.
   Folds open automatically for printing, so the PDF still contains everything. */
import { Link } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, ChevronRight, Copy, Download, Network } from "lucide-react";
import { toast } from "sonner";
import { LensSelect } from "@/components/pl/Lens";
import { useHousePolicy } from "@/lib/house-policy/context";
import { reportShareUrl } from "@/lib/report-ux";

/** Open every <details> that contains the element, then scroll to it. */
export function goTo(id: string, behavior: ScrollBehavior = "smooth") {
  const el = document.getElementById(id);
  if (!el) return;
  for (let p: HTMLElement | null = el; p; p = p.parentElement) if (p instanceof HTMLDetailsElement) p.open = true;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  requestAnimationFrame(() => el.scrollIntoView({ behavior: reduce ? "auto" : behavior, block: "start" }));
}

/** Opens folds for #hash links on load and when the hash changes; opens all folds while printing. */
export function useReportFolds() {
  useEffect(() => {
    const onHash = () => { const id = decodeURIComponent(window.location.hash.slice(1)); if (id) goTo(id, "auto"); };
    onHash();
    window.addEventListener("hashchange", onHash);
    let reopen: HTMLDetailsElement[] = [];
    const before = () => {
      reopen = [...document.querySelectorAll<HTMLDetailsElement>("main details:not([open])")];
      reopen.forEach((d) => { d.open = true; });
    };
    const after = () => { reopen.forEach((d) => { d.open = false; }); reopen = []; };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);
}

/** A section inside "Full analysis": a quiet row that expands. */
export function Fold({ id, title, meta, children, defaultOpen = false, onOpen }: { id?: string; title: string; meta?: ReactNode; children: ReactNode; defaultOpen?: boolean; onOpen?: () => void }) {
  return (
    <details id={id} open={defaultOpen} onToggle={(e) => { if (e.target === e.currentTarget && e.currentTarget.open) onOpen?.(); }} className="report-section group/fold border-t last:border-b">
      <summary className="flex cursor-pointer list-none items-center gap-3 py-4 font-medium [&::-webkit-details-marker]:hidden">
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open/fold:rotate-90" aria-hidden />
        <span>{title}</span>
        {meta && <span className="ml-auto text-right text-sm font-normal text-muted-foreground">{meta}</span>}
      </summary>
      <div className="pb-8 pl-0 sm:pl-7">{children}</div>
    </details>
  );
}

export type RailItem = { id: string; label: string; sub?: boolean };

export function ReportRail({ items, ticker, isPrivate = false, back = { to: "/", label: "All reports" } }: { items: RailItem[]; ticker?: string; isPrivate?: boolean; back?: { to: "/" | "/private"; label: string } }) {
  const { active } = useHousePolicy();
  const [current, setCurrent] = useState(items[0]?.id);
  useEffect(() => {
    const tops = items.filter((i) => !i.sub).map((i) => document.getElementById(i.id)).filter((x): x is HTMLElement => !!x);
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) setCurrent(e.target.id);
    }, { rootMargin: "-25% 0px -65% 0px" });
    tops.forEach((t) => io.observe(t));
    return () => io.disconnect();
  }, [items]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(reportShareUrl(window.location.href, active, isPrivate)); toast.success("Report link copied"); }
    catch { toast.error("Copy unavailable. Copy the address from your browser."); }
  };
  const link = (i: RailItem) => (
    <a
      href={`#${i.id}`}
      onClick={(e) => { e.preventDefault(); history.replaceState(null, "", `#${i.id}`); goTo(i.id); }}
      className={`block whitespace-nowrap rounded-md px-3 py-1.5 transition-colors lg:-ml-px lg:rounded-none lg:border-l-2 lg:py-1 ${i.sub ? "lg:pl-6 lg:text-[13px]" : ""} ${current === i.id ? "bg-brand/10 font-medium text-foreground lg:border-brand lg:bg-transparent" : "text-muted-foreground hover:text-foreground lg:border-transparent"}`}
    >{i.label}</a>
  );
  return (
    <aside className="print-hidden sticky z-30 -mx-4 border-b bg-background/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 lg:mx-0 lg:self-start lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none top-[var(--report-nav-height)] lg:top-[calc(var(--report-nav-height)+24px)]">
      <Link to={back.to} className="mb-5 hidden items-center gap-1 text-sm text-muted-foreground hover:text-foreground lg:inline-flex">
        <ArrowLeft className="h-4 w-4" />{back.label}
      </Link>
      <div className="flex items-center gap-3 lg:block">
        <nav aria-label="Report sections" className="min-w-0 flex-1 overflow-x-auto text-sm lg:overflow-visible">
          <ul className="flex gap-1 lg:block lg:space-y-0.5 lg:border-l">
            {items.map((i) => <li key={i.id} className={i.sub ? "hidden lg:block" : ""}>{link(i)}</li>)}
          </ul>
        </nav>
        {!isPrivate && <div className="shrink-0 lg:mt-8">
          <p className="mb-1.5 hidden text-xs text-muted-foreground lg:block">Lens</p>
          <LensSelect className="h-9 w-[150px] lg:w-full" />
          <p className="mt-2 hidden text-xs leading-relaxed text-muted-foreground lg:block">Changes which rules count and how much each area weighs.</p>
        </div>}
      </div>
      <div className="mt-6 hidden gap-1.5 lg:grid">
        {ticker && <Link id="map-link" to="/map" search={{ companies: ticker }} className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-1.5 text-sm hover:bg-muted">
          <Network className="h-4 w-4" />Relationship map
        </Link>}
        <button type="button" onClick={() => void copy()} className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-1.5 text-left text-sm hover:bg-muted active:translate-y-px">
          <Copy className="h-4 w-4" />Copy link
        </button>
        <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-1.5 text-left text-sm hover:bg-muted active:translate-y-px">
          <Download className="h-4 w-4" />Download PDF
        </button>
      </div>
    </aside>
  );
}

const GRADE_TILE: Record<string, string> = {
  A: "bg-grade-a text-on-grade", B: "bg-grade-b text-on-grade-dark", C: "bg-grade-c text-on-grade-dark",
  D: "bg-grade-d text-on-grade", E: "bg-grade-e text-on-grade",
};

/** The square grade tile used at the top of reports. Shows a dash when no area could be assessed. */
export function GradeTile({ grade, score, assessed = true }: { grade: string; score: number; assessed?: boolean }) {
  return (
    <div className={`flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-2xl sm:h-24 sm:w-24 ${assessed ? GRADE_TILE[grade] ?? "bg-muted" : "bg-muted"}`}>
      <span className="text-4xl font-semibold leading-none sm:text-5xl">{assessed ? grade : "—"}</span>
      {assessed && <span className="mt-1 text-xs font-medium opacity-90">{score} / 100</span>}
    </div>
  );
}

/** A clickable takeaway tile (risk, strength, key person, top question). */
export function TakeawayTile({ label, dot, children, target }: { label: string; dot: string; children: ReactNode; target?: string }) {
  const inner = <><span className="flex items-center gap-2 text-xs text-muted-foreground"><span className={`h-1.5 w-1.5 rounded-full ${dot}`} />{label}</span><span className="mt-1.5 block text-sm font-medium leading-snug">{children}</span></>;
  return target
    ? <button type="button" onClick={() => goTo(target)} className="rounded-xl border bg-card p-4 text-left transition-colors hover:border-foreground/20 active:translate-y-px">{inner}</button>
    : <div className="rounded-xl border bg-card p-4">{inner}</div>;
}
