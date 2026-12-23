/* Results of scripts/backtest-accounting.ts. Every figure comes from the saved run, including the misses. */
import raw from "@/data/backtest/accounting.json";
import type { AccountingLevel } from "@/lib/accounting/assess";
import type { SampleSummary, Split } from "@/lib/accounting/backtest";

type CaseEntry = { name: string; level: AccountingLevel; flagged: string[]; completed: number };
type Results = {
  run: string;
  years: number[];
  excluded: { notOperating: number; blankCheck: number };
  random: SampleSummary;
  cases: { id: string; name: string; asOf: string; failed: CaseEntry; peers: CaseEntry[] }[];
};
const data = raw as unknown as Results;
const { random, cases } = data;

const rate = (s: Split) => (s.companies ? (100 * s.failed) / s.companies : 0);
const percent = (s: Split) => `${rate(s).toFixed(rate(s) < 10 ? 1 : 0)}%`;
const chance = (p: number) =>
  p < 0.001 ? "under 0.1%" : `${(100 * p).toFixed(p < 0.01 ? 1 : 0)}%`;
const LEVELS: { level: AccountingLevel; label: string }[] = [
  { level: "elevated", label: "Elevated" },
  { level: "watch", label: "Watch" },
  { level: "clear", label: "No warnings" },
];
const CHECK_LABELS: Record<string, string> = {
  non_reliance: "Past statements withdrawn",
  auditor_change: "Auditor changed",
  late_filing: "Late report",
  receivables: "Receivables outgrowing sales",
  inventory: "Inventory outgrowing sales",
  beneish: "Earnings-manipulation score",
  accruals: "Profit not backed by cash",
  negative_cash: "Profit, negative operating cash",
};
const RAISED = new Set<AccountingLevel>(["elevated", "watch"]);
const names = (level: (l: AccountingLevel) => boolean) =>
  cases.filter((c) => level(c.failed.level)).map((c) => c.name);
const PEERS = cases.flatMap((c) => c.peers);
const list = (items: string[]) =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

export function AccountingBacktest() {
  const highest = Math.max(...LEVELS.map(({ level }) => rate(random.levels[level])), 1);
  const caught = names((l) => RAISED.has(l));
  const elevated = names((l) => l === "elevated");
  const checks = random.checks.filter((c) => CHECK_LABELS[c.id]).sort((a, b) => a.p - b.p);
  return (
    <div id="accounting-backtest" className="scroll-mt-24 space-y-6 border-t pt-8">
      <div className="space-y-3 leading-relaxed text-muted-foreground">
        <h3 className="text-xl font-semibold text-foreground">
          Accounting checks: a random sample
        </h3>
        <p>
          We drew {random.companies.toLocaleString("en-US")} US companies at random from those that
          filed a proxy statement in {data.years[0]}–{data.years[1]}, including ones that later
          disappeared. We ran the accounting checks using only what was public that day, then looked
          at the next 24 months. {random.failed} of them later withdrew financial statements (
          {random.withdrawn}) or filed for bankruptcy ({random.bankrupt});{" "}
          {random.withdrawn + random.bankrupt - random.failed} did both.
        </p>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">Later withdrew statements or went bankrupt</p>
        {LEVELS.map(({ level, label }) => {
          const s = random.levels[level];
          return (
            <div
              key={level}
              className="grid grid-cols-[90px_1fr_110px] items-center gap-3 text-sm sm:grid-cols-[110px_1fr_150px]"
            >
              <span>{label}</span>
              <div className="h-3 overflow-hidden rounded bg-muted">
                <div
                  className={`h-full rounded ${level === "clear" ? "bg-good/70" : level === "watch" ? "bg-warn/70" : "bg-bad/70"}`}
                  style={{ width: `${(100 * rate(s)) / highest}%` }}
                />
              </div>
              <span className="text-right tabular-nums">
                <strong className="font-semibold">{percent(s)}</strong>{" "}
                <span className="text-xs text-muted-foreground">
                  {s.failed} of {s.companies}
                </span>
              </span>
            </div>
          );
        })}
        <p className="text-xs text-muted-foreground">
          Probability of a gap this large between Elevated and No warnings by luck:{" "}
          {chance(random.elevatedVersusClear)}. Even so, most Elevated companies did not fail.
        </p>
      </div>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full min-w-[560px] text-sm">
          <caption className="px-4 pt-4 text-left text-sm font-medium">
            Which checks carried the signal
          </caption>
          <thead className="border-b text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">Check</th>
              <th className="px-4 py-3 text-right font-medium">Failed when raised</th>
              <th className="px-4 py-3 text-right font-medium">Failed when clear</th>
              <th className="px-4 py-3 text-right font-medium">Chance of this gap by luck</th>
            </tr>
          </thead>
          <tbody>
            {checks.map((c) => (
              <tr key={c.id} className="border-t">
                <td className="px-4 py-2.5">{CHECK_LABELS[c.id]}</td>
                {[c.flagged, c.clear].map((s, i) => (
                  <td key={i} className="px-4 py-2.5 text-right tabular-nums">
                    {percent(s)}{" "}
                    <span className="text-xs text-muted-foreground">
                      ({s.failed}/{s.companies})
                    </span>
                  </td>
                ))}
                <td
                  className={`px-4 py-2.5 text-right tabular-nums ${c.p < 0.05 ? "font-medium" : "text-muted-foreground"}`}
                >
                  {chance(c.p)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <article className="rounded-lg border bg-card p-5">
          <h4 className="font-semibold">On the ten blow-ups above</h4>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {elevated.length
              ? `${list(elevated)} rated Elevated. `
              : "None rated Elevated just before the news. "}
            {caught.length} of {cases.length} had at least one warning ({list(caught)}), against{" "}
            {PEERS.filter((p) => RAISED.has(p.level)).length} of {PEERS.length} peers.
          </p>
        </article>
        <article className="rounded-lg border border-bad/30 bg-bad/5 p-5">
          <h4 className="font-semibold">Missed</h4>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {list(names((l) => l === "clear"))} showed no warnings.{" "}
            {list(names((l) => l === "not_assessed"))} had no US annual report to check. For banks,
            only the filing checks apply.
          </p>
        </article>
      </div>

      <div className="rounded-lg bg-muted/50 p-4 text-xs leading-relaxed text-muted-foreground">
        <p className="font-medium text-foreground">Read before quoting</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            Thresholds were set from published research and convention before this test was run, and
            were not changed afterwards.
          </li>
          <li>
            Small, stretched companies are more likely both to file late and to fail. We did not
            adjust for size, so part of the gap may reflect that.
          </li>
          <li>
            With eight checks tested, there is about a one-in-three chance that at least one looks
            meaningful at the 5% level by luck alone.
          </li>
          <li>
            Withdrawn statements and bankruptcies are read from SEC form 8-K. Fraud, delisting and
            share-price falls that never led to either are not counted.
          </li>
          <li>
            Left out: {data.excluded.notOperating} filers with no recent annual report and{" "}
            {data.excluded.blankCheck} blank-cheque companies.
          </li>
          <li>
            This tests the accounting checks only. Governance grades have not yet been run on the
            random sample.
          </li>
        </ul>
      </div>
    </div>
  );
}
