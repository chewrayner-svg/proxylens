/* "Who controls this company": shareholders, board and outside ties, read left to right. Picking a name lights up
   its connections and lists the evidence underneath. Narrow spaces show the same groups stacked, without lines. */
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { queryOptions } from "@tanstack/react-query";
import { CheckCircle2, ExternalLink, X } from "lucide-react";
import { getCompanyNetwork } from "@/lib/network.functions";
import { ownershipMap, tiesToReview, type Member, type OwnershipMap as MapData, type TieKind } from "@/lib/network/ownership";
import type { Edge } from "@/lib/network/types";
import { quoteLink } from "@/lib/filing-view";

export const ownershipQuery = (ticker: string) =>
  queryOptions({
    queryKey: ["company-network", ticker],
    queryFn: async () => ownershipMap(await getCompanyNetwork({ data: { ticker } }), ticker),
    staleTime: 300000,
    retry: 1,
  });

const COMPANY = "company";
const SHOWN = 9;
type Line = { from: string; to: string; kind: TieKind; d: string };
const stroke: Record<TieKind, string> = { role: "stroke-brand", money: "stroke-warn", family: "stroke-lens-strict" };
const dot: Record<TieKind, string> = { role: "bg-brand", money: "bg-warn", family: "bg-lens-strict" };
const join = (names: string[]) => names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

/** Records end with a raw amount, such as "· $3300000". Drop it when the text already gives one, otherwise make it readable. */
function readableLabel(label: string) {
  const amount = /\s*·\s*\$(\d+(?:\.\d+)?)$/.exec(label);
  if (!amount) return label;
  const text = label.slice(0, amount.index);
  if (/[$€£¥]|RMB|HK/.test(text)) return text;
  return `${text} (${new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }).format(Number(amount[1]))})`;
}
const sentence = (text: string) => (text.endsWith(".") ? text : `${text}.`);

function Fact({ fact }: { fact: Edge }) {
  return (
    <div className="border-t py-3 text-sm first:border-t-0">
      <p className="break-words font-medium">{readableLabel(fact.label)}</p>
      {fact.verified && fact.evidence_quote && <p className="mt-1 break-words text-muted-foreground">“{fact.evidence_quote}”</p>}
      <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs">
        {fact.verified
          ? <span className="inline-flex items-center gap-1 font-medium text-good"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden />Quote verified</span>
          : <span className="font-medium text-grade-d">Quote not verified</span>}
        {fact.filing_url && <a href={fact.verified ? quoteLink(fact.filing_url, fact.evidence_quote) : fact.filing_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">
          Filing{fact.page > 0 ? `, page ${fact.page}` : ""}<ExternalLink className="h-3 w-3" aria-hidden />
        </a>}
      </p>
    </div>
  );
}

function Group({ title, facts }: { title: string; facts: Edge[] }) {
  if (!facts.length) return null;
  return <div className="min-w-0"><h4 className="break-words text-sm font-semibold">{title}</h4>{facts.map((f) => <Fact key={f.id} fact={f} />)}</div>;
}

function Details({ map, id, company }: { map: MapData; id: string; company: string }) {
  const member = map.members.find((m) => m.id === id);
  const holder = map.holders.find((h) => h.id === id);
  const party = map.outside.find((o) => o.id === id);
  const nameOf = (x: string) => map.members.find((m) => m.id === x)?.name ?? "";
  const summary: string[] = [];
  if (holder) summary.push(sentence(`Reported to hold ${holder.pct}% of ${company}`));
  if (member) {
    summary.push(sentence(`${member.title} at ${company}`));
    if (member.vote) summary.push(`${member.vote.support.toFixed(1)}% of votes supported them at the ${member.vote.year} election.`);
    const money = member.ties.filter((t) => t.kind === "money").length;
    if (money) summary.push(`The filing discloses dealings through ${money} outside ${money === 1 ? "party" : "parties"}.`);
  } else if (party) {
    summary.push(party.members.length > 1
      ? `Links ${join(party.members.map(nameOf))} outside the boardroom.`
      : `Connected to ${company} through ${nameOf(party.members[0] ?? "")}.`);
  }
  return (
    <>
      <p className="mt-1 text-sm text-muted-foreground">{summary.join(" ")}</p>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-x-8 gap-y-5 @2xl:grid-cols-2">
        {holder && <Group title="Shareholding" facts={[holder.fact]} />}
        {member && <Group title={`Role at ${company}`} facts={member.roles} />}
        {member && <Group title="Committees" facts={member.committees} />}
        {member?.ties.map((t) => <Group key={t.id} title={t.name} facts={t.facts} />)}
        {!member && party?.members.map((m) => <Group key={m} title={nameOf(m)} facts={map.members.find((x) => x.id === m)?.ties.find((t) => t.id === id)?.facts ?? []} />)}
      </div>
    </>
  );
}

/** Everyone and everything connected to the picked name. */
function connected(map: MapData, id: string) {
  const lit = new Set([COMPANY, id]);
  const add = (m?: Member) => m?.ties.forEach((t) => {
    lit.add(t.id);
    map.outside.find((o) => o.id === t.id)?.members.forEach((x) => lit.add(x));
  });
  add(map.members.find((m) => m.id === id));
  map.outside.find((o) => o.id === id)?.members.forEach((x) => lit.add(x));
  return lit;
}

export function OwnershipMap({ map, company, grade }: { map: MapData; company: string; grade: string }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const board = useRef<HTMLDivElement>(null), svg = useRef<SVGSVGElement>(null), details = useRef<HTMLDivElement>(null);
  const nodes = useRef(new Map<string, HTMLElement>());
  const member = map.members.find((m) => m.id === picked);
  const lit = useMemo(() => (picked ? connected(map, picked) : null), [map, picked]);

  // A picked person shows all of their outside ties. Otherwise only the ties worth a closer look are listed.
  const review = useMemo(() => tiesToReview(map), [map]);
  const listed = useMemo(() => {
    if (member) return map.outside.filter((o) => o.members.includes(member.id));
    const party = map.outside.find((o) => o.id === picked);
    return party && !review.includes(party) ? [party, ...review] : review;
  }, [map, member, picked, review]);
  const outside = all ? listed : listed.slice(0, SHOWN);
  const names = new Map([...map.holders, ...map.members, ...map.outside].map((x) => [x.id, x.name]));

  useLayoutEffect(() => {
    const host = board.current;
    if (!host) return;
    const draw = () => {
      if (!svg.current || getComputedStyle(svg.current).display === "none") { setLines([]); return; }
      const box = host.getBoundingClientRect();
      const at = (key: string) => {
        const r = nodes.current.get(key)?.getBoundingClientRect();
        return r ? { left: r.left - box.left, right: r.right - box.left, y: r.top - box.top + r.height / 2 } : null;
      };
      const next: Line[] = [];
      const link = (fromKey: string, toKey: string, from: string, to: string, kind: TieKind) => {
        const a = at(fromKey), z = at(toKey);
        if (!a || !z) return;
        const bend = (z.left - a.right) / 2;
        next.push({ from, to, kind, d: `M${a.right} ${a.y}C${a.right + bend} ${a.y} ${z.left - bend} ${z.y} ${z.left} ${z.y}` });
      };
      map.holders.forEach((h) => link(`holder:${h.id}`, COMPANY, h.id, COMPANY, "role"));
      map.members.forEach((m) => {
        link(COMPANY, `member:${m.id}`, COMPANY, m.id, "role");
        m.ties.forEach((t) => {
          link(`member:${m.id}`, `outside:${t.id}`, m.id, t.id, t.kind);
          // Two people inside the company: a small loop beside their names.
          const a = at(`member:${m.id}`), z = at(`member:${t.id}`);
          if (a && z && m.id < t.id) next.push({ from: m.id, to: t.id, kind: t.kind, d: `M${a.right} ${a.y}C${a.right + 20} ${a.y} ${z.right + 20} ${z.y} ${z.right} ${z.y}` });
        });
      });
      setLines(next);
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(host);
    return () => observer.disconnect();
  }, [map, outside.length, picked, all]);

  const pick = (id: string | null) => {
    const next = id === picked ? null : id;
    setPicked(next);
    setAll(false);
    if (next) requestAnimationFrame(() => {
      const el = details.current;
      if (el && el.getBoundingClientRect().top > window.innerHeight - 160)
        el.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    });
  };
  const active = (l: Line) => picked !== null && !!lit && (l.from === picked || l.to === picked || (!member && l.from === COMPANY && lit.has(l.to) && l.to !== COMPANY));
  const node = (group: string, id: string, name: string, note: string) => (
    <button
      key={id} type="button" aria-pressed={picked === id} onClick={() => pick(id)}
      ref={(el) => { if (el) nodes.current.set(`${group}:${id}`, el); else nodes.current.delete(`${group}:${id}`); }}
      className={`block min-h-11 w-full min-w-0 rounded-lg border px-2.5 py-1.5 text-left transition-colors ${picked === id
        ? "border-brand bg-brand/10"
        : lit?.has(id) ? "border-brand/60 bg-card" : "bg-card hover:border-foreground/30"} ${lit && !lit.has(id) ? "text-muted-foreground" : ""}`}
    >
      <span className="block text-[13px] font-medium leading-snug [overflow-wrap:anywhere]">{name}</span>
      {note && <span className="block text-xs leading-snug text-muted-foreground">{note}</span>}
    </button>
  );
  const column = "relative flex min-w-0 flex-col";
  const heading = "mb-2 text-xs font-medium text-muted-foreground @2xl:min-h-8";
  const stack = "grid flex-1 content-center gap-2 grid-cols-2 @2xl:grid-cols-1";

  return (
    <div className="@container">
      <div className="rounded-2xl border bg-muted/40 p-4 @2xl:p-5">
        <div ref={board} className="relative grid grid-cols-[minmax(0,1fr)] gap-5 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,.85fr)_minmax(0,1.15fr)_minmax(0,1.15fr)] @2xl:gap-x-9 @2xl:gap-y-0">
          <svg ref={svg} aria-hidden className="pointer-events-none absolute inset-0 hidden h-full w-full overflow-visible @2xl:block">
            {[...lines].sort((a, b) => Number(active(a)) - Number(active(b))).map((l) => (
              <path key={`${l.from}-${l.to}`} d={l.d} fill="none" strokeDasharray={l.kind === "family" ? "4 4" : undefined}
                strokeWidth={active(l) ? 2 : 1.25}
                className={`transition-colors ${active(l) || (!picked && l.kind !== "role") ? stroke[l.kind] : "stroke-foreground/15"}`} />
            ))}
          </svg>
          {map.holders.length > 0 ? <div className={column}>
            <h3 className={heading}>Largest shareholders</h3>
            <div className={stack}>{map.holders.map((h) => node("holder", h.id, h.name, `${h.pct}%`))}</div>
          </div> : <div className={column}>
            <h3 className={heading}>Largest shareholders</h3>
            <p className="flex flex-1 items-center text-xs text-muted-foreground">None above 5% recorded in this filing.</p>
          </div>}
          <div className={`${column} justify-center`}>
            <div ref={(el) => { if (el) nodes.current.set(COMPANY, el); else nodes.current.delete(COMPANY); }}
              className="rounded-lg bg-primary px-3 py-3 text-center text-primary-foreground">
              <span className="block text-sm font-semibold leading-snug [overflow-wrap:anywhere]">{company}</span>
              <span className="mt-0.5 block text-xs opacity-80">Grade {grade}</span>
            </div>
          </div>
          <div className={column}>
            <h3 className={heading}>Board and linked executives</h3>
            <div className={stack}>{map.members.map((m) => node("member", m.id, m.name, m.title === "Director" ? "" : m.title))}</div>
          </div>
          <div className={column}>
            <h3 className={heading}>{member ? `Outside ties of ${member.name}` : "Outside ties to review"}</h3>
            <div className={stack}>
              {outside.map((o) => node("outside", o.id, o.name, o.kind === "money" ? "Disclosed dealings" : o.kind === "family" ? "Family" : o.members.length > 1 ? "Shared by directors" : ""))}
              {!outside.length && <p className="text-xs text-muted-foreground">{member ? "None recorded in this filing." : "None stand out. Pick a director to see their other roles."}</p>}
              {listed.length > SHOWN && <button type="button" onClick={() => setAll(!all)} className="min-h-9 text-left text-xs font-medium text-brand hover:underline">{all ? "Show fewer" : `Show ${listed.length - SHOWN} more`}</button>}
            </div>
          </div>
        </div>
        <div className="mt-4 hidden flex-wrap gap-x-5 gap-y-1 border-t pt-3 text-xs text-muted-foreground @2xl:flex">
          {([["role", "Shareholding or role"], ["money", "Disclosed dealings"], ["family", "Family"]] as const).map(([k, label]) =>
            <span key={k} className="inline-flex items-center gap-2"><i className={`h-0.5 w-5 ${dot[k]}`} />{label}</span>)}
        </div>
      </div>
      <div ref={details} aria-live="polite" className="scroll-mt-32">
        {picked ? <div className="mt-3 rounded-2xl border bg-card p-4 @2xl:p-5">
          <div className="flex items-start justify-between gap-3">
            <h3 className="min-w-0 break-words text-base font-semibold">{names.get(picked)}</h3>
            <button type="button" onClick={() => setPicked(null)} aria-label="Close details" className="-mr-2 -mt-2 grid h-10 w-10 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
          </div>
          <Details map={map} id={picked} company={company} />
        </div> : null}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Current roles only. Holdings are as reported in the filing and can overlap, so they may add up to more than 100%. An outside tie is a prompt to look closer, not evidence of wrongdoing.</p>
    </div>
  );
}
