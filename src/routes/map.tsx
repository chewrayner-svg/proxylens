import { createFileRoute, ClientOnly, Link, useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useMemo, useState } from "react";
import { queryOptions, useSuspenseQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Network as NetworkIcon,
  Search,
  Loader2,
  Hammer,
  X,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  SlidersHorizontal,
} from "lucide-react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { Shell } from "@/components/pl/Shell";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { buildNetwork, getNetwork } from "@/lib/network.functions";
import { allReportsQuery } from "@/lib/reports";
import { EDGE_TYPES } from "@/lib/network/types";
import type { EdgeType, Network, BuildMeta } from "@/lib/network/types";
import { findConflicts } from "@/lib/network/conflicts";
import { normalisePerson } from "@/lib/network/resolution";
import { getInvestigations } from '@/lib/investigation.functions';
import { mergeInvestigationNetwork } from '@/lib/investigation';
const Graph = lazy(() => import("@/components/network/RelationshipGraph"));
const options = queryOptions({
  queryKey: ["relationship-network"],
  queryFn: () => getNetwork(),
  refetchInterval: (q) =>
    q.state.data?.builds.some((b) => b.status === "running" || b.status === "partial")
      ? 3000
      : false,
});
export const Route = createFileRoute("/map")({
  validateSearch: (input: Record<string, unknown>): { companies?: string } =>
    typeof input["companies"] === "string" ? { companies: input["companies"] } : {},
  loader: ({ context }) => context.queryClient.ensureQueryData(options),
  head: () => ({
    meta: [
      { title: "Relationship map — ProxyLens" },
      {
        name: "description",
        content:
          "Evidence-linked director, executive and organisation connections, potential conflicts and verified SEC shareholder voting history.",
      },
      { property: "og:title", content: "Relationship map — ProxyLens" },
      {
        property: "og:description",
        content:
          "Explore verified connections across analysed companies and review potential governance conflicts.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MapPage,
});
const labels: Record<EdgeType, string> = {
  director_of: "Board seats",
  executive_of: "Executive roles",
  committee_member_of: "Committees",
  affiliated_with: "Affiliations",
  family_of: "Family ties",
  related_party_with: "Related parties",
  major_holder_of: "Major holders",
};
function MapPage() {
  const { data: savedNetwork } = useSuspenseQuery(options);
  const { data: reports = [] } = useQuery(allReportsQuery);
  const qc = useQueryClient();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const tickers = [
    ...new Set([...reports.map((r) => r.meta.ticker), ...savedNetwork.builds.map((b) => b.ticker)]),
  ].sort();
  const selected =
    search.companies === undefined ? tickers : search.companies.split(",").filter(Boolean);
  const investigations = useQuery({ queryKey: ['investigation-map', selected.join(',')],
    queryFn: async () => (await Promise.all(selected.map(ticker => getInvestigations({ data: { ticker } })))).flat(),
    staleTime: 60000,
  });
  const research = useMemo(() => mergeInvestigationNetwork(savedNetwork, investigations.data ?? []), [savedNetwork, investigations.data]);
  const network = research.network;
  const [conflictsOnly, setConflictsOnly] = useState(false),
    [types, setTypes] = useState<EdgeType[]>([...EDGE_TYPES]),
    [query, setQuery] = useState(""),
    [nodeId, setNodeId] = useState<string | null>(null),
    [highlight, setHighlight] = useState<string[]>([]),
    [focus, setFocus] = useState<string | null>(null),
    [building, setBuilding] = useState<string | null>(null),
    [error, setError] = useState(""),
    [progress, setProgress] = useState("");
  const build = useServerFn(buildNetwork);
  const scoped = useMemo<Network>(
    () => ({
      ...network,
      edges: network.edges.filter((e) => selected.includes(e.company_ticker)),
      votes: network.votes.filter((v) => selected.includes(v.ticker)),
    }),
    [network, search.companies, reports],
  );
  const flags = useMemo(() => findConflicts({ ...scoped, edges: scoped.edges.filter(e => !e.id.startsWith('research:')) }), [scoped]);
  const conflictEdges = useMemo(() => new Set([...flags.flatMap((f) => f.edge_ids), ...scoped.edges.filter(e => e.id.startsWith('research:') && e.edge_type !== 'affiliated_with').map(e => e.id)]), [flags, scoped]);
  const visible = useMemo<Network>(
    () => ({
      ...scoped,
      edges: scoped.edges.filter(
        (e) => types.includes(e.edge_type) && (!conflictsOnly || conflictEdges.has(e.id)),
      ),
    }),
    [scoped, types, conflictsOnly, conflictEdges],
  );
  const entities = [...network.people, ...network.orgs];
  const node = entities.find((n) => n.id === nodeId);
  const nodeEdges = scoped.edges.filter((e) => e.source_id === nodeId || e.target_id === nodeId);
  const nodeFlags = flags.filter((f) => f.node_ids.includes(nodeId ?? ""));
  const suggestions = query.trim()
    ? entities
        .filter(
          (n) =>
            n.name.toLowerCase().includes(query.toLowerCase()) &&
            visible.edges.some((e) => e.source_id === n.id || e.target_id === n.id),
        )
        .slice(0, 8)
    : [];
  const openNode = (id: string) => {
    setNodeId(id);
    setHighlight([id]);
    setFocus(id);
    setQuery("");
  };
  async function run(ticker: string, rebuild = false) {
    if (building) return;
    setBuilding(ticker);
    setError("");
    try {
      for (let i = 0; i < 40; i++) {
        const r = await build({ data: { ticker, rebuild: rebuild && i === 0 } });
        setProgress(r.message);
        await qc.invalidateQueries({ queryKey: options.queryKey });
        if (r.status === "error") {
          setError(r.message);
          break;
        }
        if (r.status === "done") break;
        if (r.status === "busy") {
          setError("Another build is active. Progress is saved; try again after it finishes.");
          break;
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to build map data.");
    } finally {
      setBuilding(null);
    }
  }
  const verified = visible.edges.filter((e) => e.verified).length;
  const votes = scoped.votes
    .filter((v) => v.person_id === nodeId && v.verified && v.support_pct !== null)
    .sort((a, b) => a.year - b.year);
  const personDetails = network.builds
    .filter((b) => selected.includes(b.ticker))
    .flatMap((b) => {
      const meta = b.metadata as BuildMeta;
      return (meta.people_details ?? [])
        .filter((p) => normalisePerson(p.name) === node?.normalised_name)
        .map((p) => ({ ticker: b.ticker, person: p }));
    });
  return (
    <Shell>
      <div className="mx-auto max-w-6xl px-4 pb-6 pt-10 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div>
            <p className="mb-2 flex items-center gap-2 text-sm font-medium text-brand">
              <NetworkIcon className="h-4 w-4" />
              Public company research
            </p>
            <h1 className="text-3xl font-semibold">Relationship map</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {
                visible.people.filter((p) =>
                  visible.edges.some((e) => e.source_id === p.id || e.target_id === p.id),
                ).length
              }{" "}
              people · {verified}/{visible.edges.length} relationship quotes verified ·{" "}
              {flags.length} potential conflicts
            </p>
          </div>
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <input
              aria-label="Search a person or organisation"
              placeholder="Person or organisation"
              className="h-10 w-full rounded-md border bg-card pl-10 pr-3 text-sm"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <div className="absolute top-12 z-30 w-full rounded-md border bg-card p-2 shadow-elevated">
                {suggestions.map((n) => (
                  <Button
                    variant="ghost"
                    className="h-auto w-full justify-start whitespace-normal py-2 text-left"
                    key={n.id}
                    onClick={() => openNode(n.id)}
                  >
                    {n.name}
                  </Button>
                ))}
                {!suggestions.length && (
                  <p className="p-2 text-sm text-muted-foreground">No matching map entities.</p>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Companies">
            {tickers.map((t) => (
              <Button
                key={t}
                size="sm"
                variant={selected.includes(t) ? "default" : "outline"}
                aria-pressed={selected.includes(t)}
                onClick={() => {
                  const next = selected.includes(t)
                    ? selected.filter((x) => x !== t)
                    : [...selected, t];
                  void navigate({ to: "/map", search: { companies: next.join(",") } });
                }}
              >
                {t}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <label className="flex items-center gap-2 text-sm">
              <Switch
                checked={conflictsOnly}
                onCheckedChange={setConflictsOnly}
                aria-label="Show only conflicts"
              />
              Only conflicts
            </label>
            <details className="relative">
              <summary className="flex cursor-pointer list-none items-center gap-2 text-sm">
                <SlidersHorizontal className="h-4 w-4" />
                Edge types ({types.length})
              </summary>
              <div className="absolute right-0 top-8 z-30 w-56 space-y-3 rounded-md border bg-card p-4 shadow-elevated">
                {EDGE_TYPES.map((t) => (
                  <label key={t} className="flex items-center gap-3 text-sm">
                    <Checkbox
                      aria-label={labels[t]}
                      checked={types.includes(t)}
                      onCheckedChange={(v) =>
                        setTypes(v ? [...types, t] : types.filter((x) => x !== t))
                      }
                    />
                    {labels[t]}
                  </label>
                ))}
              </div>
            </details>
          </div>
        </div>
      </div>
      <section className="bg-map-canvas text-map-person" aria-label="Interactive relationship map">
        <div
          className={`mx-auto grid max-w-[1600px] ${node ? "lg:grid-cols-[minmax(0,1fr)_360px]" : ""}`}
        >
          <div className="relative min-w-0">
            <ClientOnly
              fallback={
                <div className="flex h-[560px] items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin" />
                </div>
              }
            >
              <Suspense fallback={<div className="h-[560px]" />}>
                <Graph
                  network={visible}
                  conflictEdges={conflictEdges}
                  highlight={highlight}
                  focus={focus}
                  onSelect={openNode}
                  pulseNodeIds={research.addedNodeIds}
                />
              </Suspense>
            </ClientOnly>
            {!visible.edges.length && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 text-center">
                <div>
                  <NetworkIcon className="mx-auto mb-4 h-8 w-8 text-map-company" />
                  <h2 className="text-lg font-medium">
                    {conflictsOnly
                      ? "No verified conflicts in this selection"
                      : "No relationships in this selection yet"}
                  </h2>
                  <p className="mt-2 text-sm text-map-person/60">
                    {conflictsOnly
                      ? "Change the company or edge filters."
                      : "Build map data for an analysed company below."}
                  </p>
                </div>
              </div>
            )}
          </div>
          {node && (
            <aside
              className="max-h-[640px] overflow-y-auto border-t border-map-person/15 px-5 py-6 lg:border-l lg:border-t-0"
              aria-label="Selected entity"
            >
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-xl font-semibold">{node.name}</h2>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Close entity panel"
                  onClick={() => {
                    setNodeId(null);
                    setHighlight([]);
                  }}
                >
                  <X />
                </Button>
              </div>
              {network.orgs.find((o) => o.id === node.id)?.ticker && (
                <Button asChild variant="link" className="mt-2 px-0 text-map-company">
                  <Link
                    to="/report/$ticker"
                    params={{ ticker: network.orgs.find((o) => o.id === node.id)?.ticker ?? "" }}
                  >
                    View governance report
                    <ExternalLink />
                  </Link>
                </Button>
              )}
              {new Set(nodeEdges.map((e) => e.company_ticker)).size > 1 &&
                network.people.some((p) => p.id === node.id) && (
                  <p className="mt-3 text-xs text-map-person/60">
                    Cross-company identity: matched by name, not independently confirmed.
                  </p>
                )}
              {personDetails.map(({ ticker, person }) => (
                <p key={ticker} className="mt-3 text-xs text-map-person/60">
                  {ticker}:{" "}
                  {person.independent ? "Disclosed independent" : "Not disclosed independent"}
                  {person.tenure_since_year ? ` · Since ${person.tenure_since_year}` : ""}
                </p>
              ))}
              {nodeFlags.length > 0 && (
                <div className="mt-5 space-y-3">
                  {nodeFlags.map((f) => (
                    <div key={f.id} className="border-l-2 border-map-conflict pl-3">
                      <p className="text-sm font-medium text-map-conflict">
                        {f.rule} · {f.severity}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-map-person/75">
                        {f.explanation}
                      </p>
                    </div>
                  ))}
                </div>
              )}
              {votes.length > 0 && (
                <section className="mt-6 border-t border-map-person/15 pt-5">
                  <h3 className="text-sm font-medium">Shareholder support</h3>
                  <p className="mt-1 text-xs text-map-person/60">
                    For ÷ (for + against); verified election counts only
                  </p>
                  <div className="mt-4 h-36">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={votes}>
                        <XAxis dataKey="year" stroke="var(--map-org)" fontSize={10} />
                        <YAxis domain={[0, 100]} stroke="var(--map-org)" fontSize={10} width={30} />
                        <Tooltip
                          content={({ active, payload }) =>
                            active && payload?.[0] ? (
                              <div className="border border-map-person/15 bg-map-canvas p-2 text-xs">
                                {String(payload[0].value)}% support
                              </div>
                            ) : null
                          }
                        />
                        <Line
                          type="linear"
                          dataKey="support_pct"
                          stroke="var(--map-company)"
                          strokeWidth={2}
                          dot={{ r: 3 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="mt-3 space-y-2 text-xs">
                    {votes.map((v) => (
                      <li key={v.ticker + v.year + v.filing_url}>
                        <a
                          href={v.filing_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-map-company hover:underline"
                        >
                          {v.ticker} {v.year}: {v.support_pct}% · Source: 8-K Item 5.07
                        </a>
                        <p className="mt-1 text-map-person/60">
                          For {v.for.toLocaleString()} · against {v.against.toLocaleString()}
                        </p>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {!votes.length && network.people.some((p) => p.id === node.id) && (
                <p className="mt-5 text-xs text-map-person/60">
                  No verified shareholder-election history available for this matched name.
                </p>
              )}
              <h3 className="mt-6 text-sm font-medium">Roles &amp; disclosed connections</h3>
              <div className="mt-3 divide-y divide-map-person/15">
                {nodeEdges.map((e) => (
                  <div key={e.id} className="py-4">
                    <p className="text-sm font-medium">{e.label}</p>
                    <Button
                      variant="link"
                      className="h-auto whitespace-normal px-0 py-1 text-left text-xs text-map-company"
                      onClick={() => openNode(e.source_id === node.id ? e.target_id : e.source_id)}
                    >
                      {
                        entities.find(
                          (n) => n.id === (e.source_id === node.id ? e.target_id : e.source_id),
                        )?.name
                      }
                    </Button>
                    <p className="text-xs text-map-person/60">
                      {e.company_ticker} · {e.current ? "Current" : "Past"} · page {e.page}
                    </p>
                    <blockquote className="mt-2 text-xs leading-relaxed text-map-person/75">
                      “{e.evidence_quote || "No supporting quote supplied"}”
                    </blockquote>
                    <a
                      href={e.filing_url}
                      target="_blank"
                      rel="noreferrer"
                      className={`mt-2 flex items-center gap-1 text-xs ${e.verified ? "text-map-company" : "text-map-conflict"}`}
                    >
                      {e.verified ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <AlertTriangle className="h-3 w-3" />
                      )}
                      {e.verified
                        ? "Quote verified · source filing"
                        : "Unverified · excluded from conflict rules"}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                ))}
              </div>
            </aside>
          )}
        </div>
      </section>
      <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6">
        <section>
          <div className="flex items-baseline justify-between">
            <h2 className="text-xl font-semibold">Potential conflicts to review</h2>
            <span className="text-sm text-muted-foreground">{flags.length} flags</span>
          </div>
          <div className="mt-4 divide-y border-y">
            {flags.map((f) => (
              <div key={f.id} className="py-4">
                <Button
                  variant="ghost"
                  className="h-auto w-full justify-start whitespace-normal px-0 text-left"
                  onClick={() => {
                    setHighlight(f.node_ids);
                    setFocus(f.node_ids[0] ?? null);
                    setNodeId(f.node_ids[0] ?? null);
                  }}
                >
                  <span className="mr-2 rounded-sm bg-bad/10 px-2 py-1 text-xs text-bad">
                    {f.severity}
                  </span>
                  {f.rule}
                </Button>
                <p className="mt-1 text-sm text-muted-foreground">{f.explanation}</p>
                <div className="mt-2 flex flex-wrap gap-4">
                  {[
                    ...new Set(
                      f.edge_ids
                        .map((id) => network.edges.find((e) => e.id === id)?.filing_url)
                        .filter((s): s is string => !!s),
                    ),
                  ].map((url) => (
                    <a
                      href={url}
                      key={url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-brand hover:underline"
                    >
                      SEC evidence
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ))}
                </div>
              </div>
            ))}
            {!flags.length && (
              <p className="py-5 text-sm text-muted-foreground">
                No potential conflicts found in the verified evidence for this company selection.
                Missing disclosure is not proof of no conflicts.
              </p>
            )}
          </div>
        </section>
        <section>
          <h2 className="text-xl font-semibold">Map data &amp; election coverage</h2>
          <div className="mt-4 divide-y border-y">
            {tickers.map((t) => {
              const b = network.builds.find((b) => b.ticker === t),
                meta = b?.metadata as BuildMeta | undefined;
              return (
                <div key={t} className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <div>
                    <strong className="text-sm">{t}</strong>
                    <span className="ml-3 text-xs text-muted-foreground">
                      {b?.status ?? "Not built"}
                      {meta?.proxy_complete
                        ? ` · ${meta.citations_verified}/${meta.citations_total} quotes · ${meta.vote_completed.length}/${meta.vote_filings.length} election filings · ${meta.votes_verified}/${meta.votes_total} vote rows verified`
                        : ""}
                    </span>
                    {meta?.warnings?.map((w, i) => (
                      <p className="mt-1 max-w-3xl text-xs text-muted-foreground" key={i}>
                        {w}
                      </p>
                    ))}
                    {meta?.model && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {meta.model} · {meta.seconds.toFixed(1)} seconds · DEF 14A filed{" "}
                        {meta.filing_date}
                      </p>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!!building || b?.status === "running"}
                    aria-label={`Build map data for ${t}`}
                    onClick={() => void run(t, b?.status === "done")}
                  >
                    {building === t ? <Loader2 className="animate-spin" /> : <Hammer />}
                    {b?.status === "done"
                      ? meta && meta.votes_total > meta.votes_verified
                        ? "Rebuild map data"
                        : "Rebuild map data"
                      : b?.status === "partial"
                        ? "Continue build"
                        : "Build map data"}
                  </Button>
                </div>
              );
            })}
          </div>
          {building && (
            <p role="status" className="mt-3 text-sm text-brand">
              {building}: {progress || "Finding the filing…"}
            </p>
          )}
          {error && (
            <p role="alert" className="mt-3 text-sm text-bad">
              {error}
            </p>
          )}
        </section>
        <section className="border-t pt-6">
          <h2 className="text-lg font-semibold">Methodology &amp; limits</h2>
          <div className="mt-3 grid gap-4 text-sm leading-relaxed text-muted-foreground md:grid-cols-2">
            <p>
              Extraction models used:{" "}
              {[
                ...new Set(
                  network.builds
                    .filter((b) => selected.includes(b.ticker))
                    .flatMap((b) => {
                      const m = b.metadata as BuildMeta;
                      return [m.model, ...Object.values(m.vote_models ?? {})].filter(Boolean);
                    }),
                ),
              ].join(", ") || "None yet"}
              . Relationships come from current SEC DEF 14A biographies, beneficial ownership and
              related-party disclosures. Every quote is matched against filing text; unverified
              items remain visible but are excluded from all conflict flags. Past affiliations do
              not count as current board seats.
            </p>
            <p>
              People are linked only when normalised full names match exactly: lower case,
              punctuation, middle initials and suffixes removed. No fuzzy matching. Cross-company
              links are labelled “matched by name”; identical names can still refer to different
              people. Organisation names are normalised by removing legal suffixes.
            </p>
            <p>
              Shareholder support comes from 8-K Item 5.07 election results within the last three
              years, not directors’ votes inside board meetings, which are not public. Numbers must
              match a named voting row. Missing, withheld-only or unverified results are not
              charted; coverage may be incomplete.
            </p>
            <p>
              Flags follow deterministic rules using verified, current relationships only. They
              indicate potential conflicts to review, not findings of wrongdoing. Builds save each
              completed filing; if interrupted, use Continue build. Active calls are request-bound
              and do not continue indefinitely after a tab closes.
            </p>
          </div>
        </section>
      </div>
    </Shell>
  );
}
