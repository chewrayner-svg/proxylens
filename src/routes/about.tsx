import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Shell } from "@/components/pl/Shell";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About ProxyLens — governance research for independent investors" },
      { name: "description", content: "What ProxyLens does, how its agent and rules work, what to try, the business model and honest limitations, in under two minutes." },
      { property: "og:title", content: "About ProxyLens" },
      { property: "og:description", content: "The agent gathers, the rules judge: governance grades with every finding quoted from the filing." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
      { property: "og:url", content: "https://proxylens.lovable.app/about" },
    ],
    links: [{ rel: "canonical", href: "https://proxylens.lovable.app/about" }],
  }),
  component: AboutPage,
});

function Block({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold sm:text-2xl"><span className="mr-2 text-muted-foreground">{n}.</span>{title}</h2>
      <div className="space-y-3 leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}

function AboutPage() {
  return (
    <Shell>
      <div className="mx-auto max-w-3xl space-y-10 px-4 py-10 sm:px-6 sm:py-14">
        <header className="space-y-3">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">About</p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">ProxyLens in two minutes</h1>
        </header>
        <Block n={1} title="Problem">
          <p>Small funds, family offices and individual investors can't afford proxy advisers: ISS and Glass Lewis hold 90%+ of the market. DEF 14A filings run 70–460 pages, and 48% of asset managers have no one on stewardship.</p>
        </Block>
        <Block n={2} title="What ProxyLens does">
          <p>Type a ticker. ProxyLens fetches the latest SEC filing, grades governance A–E against a published, toggleable rule set, and quotes the filing for every finding. Unverified quotes never move a grade.</p>
        </Block>
        <Block n={3} title="How the AI works (agentic)">
          <p>An agent takes each red flag, decides which SEC filings to search, and records a finding only if its quote passes a word-for-word check. <strong className="text-foreground">The agent gathers, the rules judge.</strong></p>
          <Button asChild variant="outline"><Link to="/report/$ticker" params={{ ticker: "TSLA" }} hash="follow-thread">Watch the agent trace (Tesla replay)</Link></Button>
        </Block>
        <Block n={4} title="Try it">
          <div className="flex flex-wrap gap-2">
            <Button asChild><Link to="/report/$ticker" params={{ ticker: "TSLA" }}>Tesla</Link></Button>
            <Button asChild variant="outline"><Link to="/report/$ticker" params={{ ticker: "X-KWEICHOW" }}>Moutai · Chinese filings</Link></Button>
            <Button asChild variant="outline"><Link to="/backtest/SMCI">SMCI backtest</Link></Button>
          </div>
        </Block>
        <Block n={5} title="Business model">
          <ul className="list-disc space-y-1 pl-5">
            <li><strong className="text-foreground">Free:</strong> 10 searches a month.</li>
            <li><strong className="text-foreground">Pro:</strong> ~$2,000/month for small funds.</li>
            <li><strong className="text-foreground">Private-company add-on.</strong></li>
          </ul>
          <p>Target market: ~7,800 small and mid-sized managers and family offices.</p>
        </Block>
        <Block n={6} title="Built today at Oxford FinHack">
          <ul className="list-disc space-y-1 pl-5">
            <li>Agent investigation of red flags</li>
            <li>Live agent trace and saved-run replay</li>
            <li>Chinese filings, with verified quotes and translations</li>
            <li>SMCI point-in-time backtest</li>
            <li>Public chatter snapshot</li>
          </ul>
        </Block>
        <Block n={7} title="Limitations">
          <ul className="list-disc space-y-1 pl-5">
            <li>US SEC and Chinese A-share filings only so far.</li>
            <li>The grade flags risk, not timing.</li>
            <li>Public chatter is a snapshot and is not graded.</li>
          </ul>
        </Block>
      </div>
    </Shell>
  );
}
