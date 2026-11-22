import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/pl/Shell";
import { Methodology } from "@/components/pl/Methodology";
import { reportList } from "@/lib/reports";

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
    const r = reportList()[0]!;
    return (
      <Shell>
        <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
          <h1 className="text-3xl font-semibold tracking-tight">Methodology</h1>
          <p className="mt-2 text-muted-foreground">Every report is checked against the same published policy and scored with fixed, transparent rules.</p>
          <div className="mt-8"><Methodology report={r} defaultOpen /></div>
          <section className="mt-10 border-t pt-8" aria-labelledby="conduct-benchmark">
            <p className="text-sm font-medium text-muted-foreground">Additional benchmark</p>
            <h2 id="conduct-benchmark" className="mt-2 text-xl font-semibold">Controversies and conduct</h2>
            <p className="mt-3 text-sm text-muted-foreground">Lawsuits, regulatory fines, bribery or fraud allegations, whistleblowing cases, and culture problems.</p>
            <p className="mt-3 text-sm">How the board responded when something went wrong.</p>
            <p className="mt-4 text-xs text-muted-foreground">This benchmark is not included in current report scores. Allegations are not findings of wrongdoing; any assessment must be supported by the source filing.</p>
          </section>
        </div>
      </Shell>
    );
  },
});
