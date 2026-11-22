import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/pl/Shell";
import { Methodology } from "@/components/pl/Methodology";
import { reportList } from "@/lib/reports";
import { POLICY } from "@/lib/engine/policy";
import { WEIGHTS, SCORING_VERSION } from "@/lib/engine/scoring";

export const Route = createFileRoute("/methodology")({
  head: () => ({
    meta: [
      { title: "Methodology — ProxyLens" },
      { name: "description", content: "The published governance policy and scoring rules behind every ProxyLens report." },
      { property: "og:title", content: "ProxyLens methodology" },
      { property: "og:description", content: "Published governance policy and transparent scoring rules." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => {
    const source = reportList()[0];
    if (!source) return null;
    const r = { ...source, policy: POLICY.map(([name, rule]) => ({ name, rule })), score: { ...source.score, weights: WEIGHTS }, meta: { ...source.meta, scoring_version: SCORING_VERSION } };
    return (
      <Shell>
        <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
          <h1 className="text-3xl font-semibold tracking-tight">Methodology</h1>
          <p className="mt-2 text-muted-foreground">Every report is checked against the same published policy and scored with fixed, transparent rules.</p>
          <div className="mt-8"><Methodology report={r} defaultOpen showConductBenchmark /></div>
        </div>
      </Shell>
    );
  },
});
