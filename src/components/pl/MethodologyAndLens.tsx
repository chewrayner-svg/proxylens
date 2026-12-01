/* Methodology & lens: one page for "how grades are made" and "set your own rules". Used by /methodology and /policy. */
import { Shell } from "@/components/pl/Shell";
import { Methodology } from "@/components/pl/Methodology";
import { PolicyEditor } from "@/components/pl/PolicyEditor";
import { reportList } from "@/lib/reports";
import { PolicyCard } from "@/components/pl/PolicyCard";
import { POLICY, SECTOR_POLICY_NAMES } from "@/lib/engine/policy";
import { WEIGHTS, SCORING_VERSION, CATEGORIES, SECTOR_WEIGHTS } from "@/lib/engine/scoring";
import { SECTOR_LABELS, SIC_MAPPING, type Sector } from "@/lib/engine/sector";
import { RULES } from "@/lib/house-policy/policy";

const JUMP = [["lens", "Your lens"], ["how-scoring-works", "How scoring works"], ["sector-profiles", "Sector profiles"]] as const;

export function MethodologyAndLens() {
  const source = reportList()[0];
  const r = source ? { ...source, policy: POLICY.map(([name, rule]) => ({ name, rule })), score: { ...source.score, weights: WEIGHTS }, meta: { ...source.meta, scoring_version: SCORING_VERSION } } : null;
  return (
    <Shell>
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight">Methodology &amp; lens</h1>
        <p className="mt-2 text-muted-foreground">One published rule set produces every grade. Your lens decides which rules count, how strict they are and how much each area weighs.</p>
        <nav aria-label="On this page" className="mt-5 flex flex-wrap gap-2">
          {JUMP.map(([id, label]) => <a key={id} href={`#${id}`} className="rounded-full border px-3 py-1 text-xs font-medium hover:bg-muted">{label}</a>)}
        </nav>
        <section id="lens" className="mt-10 scroll-mt-24">
          <PolicyEditor />
        </section>
        <section id="how-scoring-works" className="mt-14 scroll-mt-24 border-t pt-10">
          <h2 className="text-2xl font-semibold tracking-tight">How scoring works</h2>
          <p className="mt-2 text-sm text-muted-foreground">Facts are extracted once per filing and their evidence quotes are verified against the source. Your lens decides what counts as a risk, how areas are weighted and how to vote, so two investors can reach different, transparent conclusions from the same evidence without rerunning AI. Unverified or undisclosed facts never trigger a rule.</p>
          {r && <div className="mt-8"><Methodology report={r} defaultOpen showConductBenchmark /></div>}
        </section>
        <SectorProfiles />
      </div>
    </Shell>
  );
}

const SECTOR_ORDER: Sector[] = ["default", "tech", "financials", "industrial"];
const SECTOR_RULE_TEXT: Record<string, string> = {
  risk_committee: "No board committee dedicated to risk.",
  risk_chair_independent: "Risk committee chair is not independent.",
  risk_expert: "A director has named risk expertise. Strength only.",
  cro_access: "Chief Risk Officer doesn't report to the board. Direct access is a strength.",
  risk_adjusted_pay: "Bonus rewards returns (e.g. ROE, EPS) with no risk adjustment.",
  regulatory_enforcement: "A current regulator enforcement action or consent order.",
  safety_committee: "No board committee covers safety or operations.",
  safety_in_pay: "No safety or quality measure in executive pay.",
  safety_event: "A fatality, major recall or environmental penalty in the last 3 years.",
};
function SectorProfiles() {
  return (
    <section id="sector-profiles" className="mt-12 scroll-mt-24 space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Sector profiles</h2>
        <p className="mt-2 text-sm text-muted-foreground">A company's sector comes from its SEC industry (SIC) code, and sets its area weights and sector rules. Companies without an SEC code use General.</p>
      </div>
      <dl className="grid gap-3 text-sm sm:grid-cols-3">
        {(Object.keys(SIC_MAPPING) as (keyof typeof SIC_MAPPING)[]).map((s) => <div key={s} className="rounded-lg bg-muted/50 p-4"><dt className="font-medium">{SECTOR_LABELS[s]}</dt><dd className="mt-1 text-muted-foreground">SIC {SIC_MAPPING[s]}</dd></div>)}
      </dl>
      <p className="text-sm text-muted-foreground">Everything else, or an unknown code, uses <strong className="text-foreground">General</strong>.</p>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        {POLICY.filter(([name]) => SECTOR_POLICY_NAMES.includes(name)).map(([name, rule]) => <PolicyCard key={name} name={name} rule={rule} />)}
      </dl>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[560px] text-sm">
          <thead><tr className="border-b"><th className="px-4 py-3 text-left font-medium">Area</th>{SECTOR_ORDER.map((s) => <th key={s} className="px-4 py-3 text-right font-medium">{SECTOR_LABELS[s]}</th>)}</tr></thead>
          <tbody>{CATEGORIES.map((c) => <tr key={c} className="border-t"><td className="px-4 py-2">{c}</td>{SECTOR_ORDER.map((s) => <td key={s} className="px-4 py-2 text-right tabular-nums">{SECTOR_WEIGHTS[s][c]}%</td>)}</tr>)}</tbody>
        </table>
      </div>
      <p className="text-sm text-muted-foreground">{"\n"}</p>
      {(["Risk oversight", "Safety & operations"] as const).map((area) => (
        <div key={area}>
          <h3 className="font-semibold">{area} rules {area === "Risk oversight" ? "(financials)" : "(industrial & manufacturing)"}</h3>
          <ul className="mt-2 space-y-1.5 text-sm">{RULES.filter((r) => r.area === area).map((r) => <li key={r.id}><span className="font-medium">{r.name}</span>{r.id === "risk_expert" ? "" : ` (${r.severity})`}: <span className="text-muted-foreground">{SECTOR_RULE_TEXT[r.id]}</span></li>)}</ul>
        </div>
      ))}
      <div>
        <h3 className="font-semibold">{"\n"}</h3>
        <p className="mt-2 text-sm text-muted-foreground">{"\n"}</p>
      </div>
      <p className="text-xs text-muted-foreground">{"\n"}</p>
    </section>
  );
}
