import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell, GradeBadge } from "@/components/pl/Shell";
import { reportList, allReportsQuery } from "@/lib/reports";
import { useQuery } from "@tanstack/react-query";
import { usePolicyReports, useHousePolicy } from "@/lib/house-policy/context";
import { asSector, sectorPercentile, SECTOR_LABELS } from "@/lib/engine/sector";
import { LensChip, LensSelect } from "@/components/pl/Lens";
import { severeConflicts } from "@/lib/report-ux";
import type { Report } from "@/lib/report-types";

export const Route = createFileRoute("/compare")({
  head: () => ({
    meta: [
      { title: "Compare governance — ProxyLens" },
      { name: "description", content: "Side-by-side governance scores, board independence and key-person risk across companies." },
      { property: "og:title", content: "Compare company governance — ProxyLens" },
      { property: "og:description", content: "Side-by-side governance comparison of proxy statements." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Compare,
});

const lvl = { low: 1, medium: 2, high: 3 } as const;
type Row = { l: string; v: (r: Report) => number | null; show: (r: Report) => string; higher: boolean };

function Compare() {
  const { data: sourceReports = reportList() } = useQuery(allReportsQuery);
  const rs = usePolicyReports(sourceReports);
  const { active } = useHousePolicy();
  const cats = [...new Set(rs.flatMap((r) => Object.keys(r.score.weights).filter((k) => (r.score.weights[k] ?? 0) > 0)))];
  const rank = (r: Report) => sectorPercentile({ overall: r.score.overall, sector: asSector(r.meta.sector) }, rs.map((s) => ({ overall: s.score.overall, sector: asSector(s.meta.sector) })));
  const mixed = new Set(rs.map((r) => asSector(r.meta.sector))).size > 1;
  const rows: Row[] = [
    { l: "Overall score", v: (r) => r.score.coverage?.assessed === 0 ? null : r.score.overall, show: (r) => r.score.coverage?.assessed === 0 ? 'Not assessed' : `${r.score.overall}`, higher: true },
    { l: "Percentile rank", v: (r) => rank(r).rank, show: (r) => `${rank(r).rank}${rank(r).label.startsWith("within") ? " (in sector)" : " (all)"}`, higher: true },
    ...cats.map((c) => ({ l: c, v: (r: Report) => ((r.score.weights[c] ?? 0) > 0 ? r.score.by_category[c] ?? null : null), show: (r: Report) => ((r.score.weights[c] ?? 0) > 0 ? r.score.by_category[c] === undefined ? 'Not assessed' : `${r.score.by_category[c]} · ${r.score.weights[c]}%` : "—"), higher: true })),
    { l: "Severe conflicts", v: (r) => severeConflicts(r.flags).length, show: (r) => `${severeConflicts(r.flags).length || "None"}`, higher: false },
    { l: "Board independence", v: (r) => r.score.board_independence_pct, show: (r) => `${r.score.board_independence_pct}%`, higher: true },
    { l: "CEO is also chair", v: (r) => (r.board.ceo_is_chair ? 1 : 0), show: (r) => (r.board.ceo_is_chair ? "Yes" : "No"), higher: false },
    { l: "Key-person risk", v: (r) => lvl[r.key_person.dependency_level], show: (r) => r.key_person.dependency_level, higher: false },
  ];
  return (
    <Shell>
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight">Compare</h1>
        <p className="mt-2 text-muted-foreground">The better value in each row is highlighted.</p>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">Lens: <LensChip policy={active} /><LensSelect className="w-[220px]" /></div>
        {mixed && <p className="mt-2 text-sm text-muted-foreground">These companies are in different sectors, so their area weights differ. <Link to="/methodology" hash="sector-profiles" className="text-brand hover:underline">See sector profiles</Link>.</p>}
        <div className="mt-8 overflow-x-auto rounded-2xl border bg-card shadow-soft">
          <table className="table-fixed text-sm" style={{ width: `${220 + rs.length * 150}px` }}>
            <thead><tr className="border-b"><th className="w-[220px] px-4 py-4 text-left" />{rs.map((r) => (
              <th key={r.meta.ticker} className="w-[150px] px-4 py-4 text-center align-top"><Link to="/report/$ticker" params={{ ticker: r.meta.ticker }} className="inline-flex flex-col items-center gap-2 hover:opacity-80"><GradeBadge grade={r.score.grade} coverage={r.score.coverage} /><span className="font-semibold">{r.meta.ticker}</span><span className="line-clamp-2 text-xs font-normal text-muted-foreground">{r.meta.company}</span><span className="rounded-full border px-2 py-0.5 text-[11px] font-normal text-muted-foreground">{SECTOR_LABELS[asSector(r.meta.sector)]}</span></Link></th>
            ))}</tr></thead>
            <tbody>{rows.map((row) => {
              const vals = rs.map(row.v).filter((x): x is number => x !== null);
              const best = row.higher ? Math.max(...vals) : Math.min(...vals);
              const tie = vals.every((x) => x === best);
              return (
                <tr key={row.l} className="border-t">
                  <td className="px-4 py-3 text-left align-middle font-medium">{row.l}</td>
                  {rs.map((r) => {
                    const win = !tie && row.v(r) === best;
                    return <td key={r.meta.ticker} className="px-4 py-3 text-center align-middle capitalize tabular-nums"><span className={`inline-block whitespace-nowrap rounded-md px-2.5 py-1 ${row.v(r) === null ? 'text-muted-foreground' : win ? "bg-good/10 font-semibold text-good" : ""}`}>{row.show(r)}</span></td>;
                  })}
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      </div>
    </Shell>
  );
}
