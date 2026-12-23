import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Shell } from "@/components/pl/Shell";
import { WhyContent } from "@/components/pl/WhyContent";
import { AccountingBacktest } from "@/components/pl/AccountingBacktest";
import { BacktestSummary } from "@/components/pl/BacktestSummary";
import { PITCH_DECK_URL } from "@/lib/links";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About ProxyLens — what it is, why it matters, and the backtest" },
      { name: "description", content: "What ProxyLens does, why it matters, and a 40-filing point-in-time backtest of companies that later blew up." },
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
      <div className="mx-auto max-w-4xl space-y-10 px-4 py-10 sm:px-6 sm:py-14">
        <header className="space-y-3">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">About ProxyLens</h1>
          <nav aria-label="On this page" className="flex flex-wrap gap-2">
            {[["overview", "In two minutes"], ["why", "Why ProxyLens"], ["backtest", "Backtest: 40 filings"], ["accounting-backtest", "Backtest: 1,000 random companies"], ["pitch-deck", "Pitch deck"]].map(([id, label]) => (
              <a key={id} href={`#${id}`} className="rounded-full border px-3 py-1 text-xs font-medium hover:bg-muted">{label}</a>
            ))}
          </nav>
        </header>
        <div id="overview" className="scroll-mt-24 space-y-10">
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
            <Button asChild variant="outline"><a href="#backtest">See the backtest</a></Button>
          </div>
        </Block>
        <Block n={5} title="Business model">
          <ul className="list-disc space-y-1 pl-5">
            <li><strong className="text-foreground">Free:</strong> every report already analysed on the Balanced lens, plus Companies House scans.</li>
            <li><strong className="text-foreground">Pro:</strong> $500/month for funds and family offices: your own policy, new analyses on demand, the relationship map and private-company document checks. <Link to="/" hash="pricing" className="text-brand hover:underline">See pricing</Link></li>
          </ul>
          <p>Target market: ~7,800 small and mid-sized managers and family offices.</p>
        </Block>
        <Block n={6} title="Limitations">
          <ul className="list-disc space-y-1 pl-5">
            <li>Automatic coverage is US SEC filers and UK companies at Companies House. For any other company, including Chinese A-shares, you upload the annual report.</li>
            <li>The grade flags risk, not timing.</li>
            <li>Public chatter is a snapshot and is not graded.</li>
          </ul>
        </Block>
        </div>
        <section id="why" className="scroll-mt-24 border-t pt-10">
          <h2 className="mb-8 text-2xl font-semibold tracking-tight sm:text-3xl">Why ProxyLens</h2>
          <WhyContent />
        </section>
        <section id="backtest" className="scroll-mt-24 border-t pt-10">
          <h2 className="mb-6 text-2xl font-semibold tracking-tight sm:text-3xl">Backtest: would it have warned you?</h2>
          <BacktestSummary />
          <div className="mt-10"><AccountingBacktest /></div>
        </section>
        <section id="pitch-deck" className="scroll-mt-24 border-t pt-10">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Pitch deck</h2>
          <p className="mt-3 leading-relaxed text-muted-foreground">The story in 16 slides: the problem, the product, the market and the team. Use the arrow keys to move between slides.</p>
          <Button asChild className="mt-5">
            <a href={PITCH_DECK_URL} target="_blank" rel="noopener noreferrer">Open the pitch deck <span aria-hidden>↗</span></a>
          </Button>
        </section>
      </div>
    </Shell>
  );
}
