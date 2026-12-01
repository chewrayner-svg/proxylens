import { Link } from "@tanstack/react-router";
import { useEffect, useRef, type ReactNode } from "react";
import type { ScoreCoverage } from '@/lib/coverage';
import { PITCH_DECK_URL } from '@/lib/links';

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
      <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden>
        <circle
          cx="11"
          cy="11"
          r="7.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          className="text-brand"
        />
        <circle cx="11" cy="11" r="3" className="fill-brand/40" />
        <path
          d="M16.5 16.5 21 21"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          className="text-brand"
        />
      </svg>
      <span>ProxyLens</span>
    </Link>
  );
}

export function Shell({ children, dark }: { children: ReactNode; dark?: boolean }) {
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = navRef.current; if (!element) return;
    const measure = () => document.documentElement.style.setProperty('--report-nav-height', `${element.getBoundingClientRect().height}px`);
    measure(); const observer = new ResizeObserver(measure); observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const link = "rounded-md px-3 py-1.5 text-sm transition-colors hover:bg-foreground/5";
  return (
    <div className="flex min-h-screen flex-col">
      <header ref={navRef}
        className={`site-nav print-hidden sticky top-0 z-40 border-b backdrop-blur-md ${dark ? "border-navy-foreground/10 bg-navy/85 text-navy-foreground" : "bg-background/80"}`}
      >
        <div className="mx-auto flex min-h-14 max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
          <Logo />
          <nav className="flex flex-wrap items-center justify-end gap-0 sm:gap-1">
            <Link to="/" hash="reports" className={link}>
              Reports
            </Link>
            <Link to="/compare" className={link} activeProps={{ className: "font-medium" }}>
              Compare
            </Link>
            <Link to="/map" className={link} activeProps={{ className: "font-medium" }}>
              Map
            </Link>
            <Link to="/methodology" className={link} activeProps={{ className: "font-medium" }}>
              Methodology &amp; lens
            </Link>
            <Link to="/private" className={link} activeProps={{ className: "font-medium" }}>
              Private companies
            </Link>
            <Link to="/about" className={link} activeProps={{ className: "font-medium" }}>About</Link>
            <a href={PITCH_DECK_URL} target="_blank" rel="noopener noreferrer" className={link} aria-label="Pitch deck (opens in a new tab)">
              Pitch deck <span aria-hidden>↗</span>
            </a>
          </nav>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="print-hidden border-t bg-muted/40">
        <div className="mx-auto max-w-6xl px-4 py-8 text-sm text-muted-foreground sm:px-6">
          <p>
            ProxyLens is a prototype built at Code the Change, Oxford. Analysis is AI-generated from
            public SEC filings and is not investment advice. Always check the source filing.
          </p>
          <nav className="mt-3 flex flex-wrap gap-4">
            <Link to="/terms" className="underline-offset-4 hover:underline">
              Terms &amp; Conditions
            </Link>
            <Link to="/privacy" className="underline-offset-4 hover:underline">
              Privacy Policy
            </Link>
            <Link to="/glossary" className="underline-offset-4 hover:underline">Glossary</Link>
            <Link to="/about" hash="why" className="underline-offset-4 hover:underline">Why ProxyLens</Link>
            <a href={PITCH_DECK_URL} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:underline">Pitch deck ↗</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

export function GradeBadge({
  grade,
  score,
  size = "sm",
  coverage,
}: {
  grade: string;
  score?: number;
  size?: "sm" | "lg";
  coverage?: ScoreCoverage | undefined;
}) {
  if (coverage) return (
    <div className={size === 'lg' ? 'flex max-w-full flex-wrap items-center gap-4' : 'flex max-w-36 flex-col items-center gap-2'}>
      <GradeBadge grade={coverage.assessed ? grade : '—'} {...(coverage.assessed && score !== undefined ? { score } : {})} size={size} />
      <div className="max-w-44 space-y-1 text-center">
        <span className="inline-block rounded-md border bg-muted/50 px-2 py-1 text-xs font-normal leading-relaxed text-muted-foreground">Coverage: {coverage.assessed} of {coverage.total} areas assessed</span>
        {coverage.provisional && <span className="block text-xs font-semibold text-muted-foreground">Provisional</span>}
      </div>
    </div>
  );
  const cls =
    {
      A: "bg-grade-a text-on-grade",
      B: "bg-grade-b text-on-grade-dark",
      C: "bg-grade-c text-on-grade-dark",
      D: "bg-grade-d text-on-grade",
      E: "bg-grade-e text-on-grade",
    }[grade] ?? "bg-muted";
  if (size === "lg")
    return (
      <div
        className={`flex h-28 w-28 shrink-0 flex-col items-center justify-center rounded-full shadow-elevated ring-8 ring-background ${cls}`}
      >
        <span className="text-5xl font-bold leading-none">{grade}</span>
        {score !== undefined && (
          <span className="mt-1 text-xs font-medium opacity-90">{score} / 100</span>
        )}
      </div>
    );
  return (
    <span
      className={`inline-flex h-10 w-10 items-center justify-center rounded-full text-lg font-bold ${cls}`}
    >
      {grade}
    </span>
  );
}

export function Section({
  title,
  id,
  children,
  aside,
}: {
  title: string;
  id?: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section id={id} className="animate-fade-up report-section">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}
