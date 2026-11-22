import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Shell } from "@/components/pl/Shell";

export const Route = createFileRoute("/why")({
  head: () => ({
    meta: [
      { title: "Why ProxyLens — Governance research for smaller investors" },
      { name: "description", content: "The problem ProxyLens solves, its voting lenses, competitors, market assumptions and business model." },
      { property: "og:title", content: "Why ProxyLens" },
      { property: "og:description", content: "Transparent governance research for small investors, funds, family offices and angels." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: WhyPage,
});

const PAIN_FEATURE = [
  ["long technical filings", "Key takeaways"],
  ["can't trust AI", "every claim a verified quote"],
  ["black-box advisers", "published policy and formula"],
  ["one-size-fits-all", "voting lenses"],
  ["not every company files a proxy", "10-K, 20-F, 40-F, prospectus, fund and UK annual report fallbacks"],
  ["hidden conflicts", "relationship map"],
  ["private-company due diligence", "Companies House scan and data room check"],
  ["key-person risk unmeasured", "dedicated key-person area"],
];
const COMPETITORS = [
  ["ISS", "institutions, 3,000+ clients", "not published", "low", "no", "yes for a fee", "no", "no"],
  ["Glass Lewis", "~1,300 clients", "not published", "low", "no", "moving to custom-only from 2027", "no", "no"],
  ["ESG ratings e.g. MSCI/Sustainalytics", "institutions", "enterprise", "low, a score", "no", "no", "limited", "no"],
  ["people-data e.g. BoardEx", "banks/advisers", "enterprise", "data, no judgement", "n/a", "no", "partial", "no"],
  ["retail voting apps e.g. Tumelo", "platforms", "B2B", "little analysis", "no", "preference-based", "no", "yes"],
  ["general AI chatbots", "anyone", "cheap", "unpredictable", "no, can invent facts", "no", "no", "yes"],
  ["ProxyLens", "small investors, small funds, family offices, angels", "Free tier; Pro ~$2,000/month ($24k/yr)", "published policy and formula", "yes, every claim", "yes, built in", "yes (UK)", "yes"],
];
const SOURCE_URLS = [
  "https://finpolicy.georgetown.edu/wp-content/uploads/2026/05/Proxy-Advisors.pdf",
  "https://www.builtinchicago.org/job/investment-stewardship-analyst/9919411",
  "https://www.investmentadviser.org/iaatoday/press-release/2026-investment-adviser-industry-snapshot-shows-continued-growth-in-demand-for-adviser-services/",
  "https://www.blackrock.com/corporate/about-us/investment-stewardship/blackrock-voting-choice",
  "https://corpgov.law.harvard.edu/2025/11/06/constant-campaign-retail-engagement-in-sunny-days/",
  "https://marketintelo.com/report/proxy-advisory-services-market",
  "https://fortune.com/2020/07/01/wirecard-fraud-shareholder-lawsuits/",
  "https://www.nber.org/papers/w8449",
];

function Assumption() {
  return <span className="ml-1 inline-flex align-middle rounded border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">assumption</span>;
}
function Band({ number, title, children }: { number: string; title: string; children: ReactNode }) {
  return <section className="border-t pt-8">
    <div className="mb-5 flex items-baseline gap-3"><span className="text-xs font-medium tabular-nums text-brand">{number}</span><h2 className="text-xl font-semibold">{title}</h2></div>
    {children}
  </section>;
}
function WhyPage() {
  return (
    <Shell>
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-semibold">Why ProxyLens</h1>
        <div className="mt-8 space-y-10">
          <Band number="01" title="The problem">
            <p className="text-lg leading-relaxed">Every investor who owns shares carries governance risk, but only the largest investors can afford to analyse it.</p>
            <ul className="mt-5 list-disc space-y-3 pl-5 text-sm leading-relaxed text-muted-foreground">
              <li>Who has it: individual investors, small asset and wealth managers, family offices, small pension schemes, charities, angels and small VC funds.</li>
              <li>Filings run to 70–460 pages (Tesla 96, Apple 103, MINISO's 20-F 464).</li>
              <li>Today they either pay a proxy adviser (ISS and Glass Lewis hold an estimated 90–97% of the market; prices not published), hire an analyst (posted US base pay about $90k–$170k), or vote blind / don't vote.</li>
            </ul>
          </Band>
          <Band number="02" title="Why now">
            <div className="grid gap-4 sm:grid-cols-3">
              {[
                ["Retail investors are getting the vote", "BlackRock Voting Choice: $3.96 trillion eligible; Vanguard: 20 million eligible clients in 2026."],
                ["The incumbents are under pressure", "2025 House hearing; Glass Lewis ending its benchmark policy in 2027 for custom policies."],
                ["AI made it cheap", "A full analysis costs under $1 and is cached for everyone."],
              ].map(([title, text]) => <article key={title} className="rounded-lg border bg-card p-5 shadow-soft"><h3 className="font-semibold">{title}</h3><p className="mt-3 text-sm leading-relaxed text-muted-foreground">{text}</p></article>)}
            </div>
          </Band>
          <Band number="03" title="How ProxyLens solves it">
            <div className="overflow-x-auto rounded-lg border bg-card">
              <table className="w-full table-fixed text-left text-sm">
                <caption className="sr-only">Pain → Feature</caption>
                <thead className="border-b bg-muted/60"><tr><th scope="col" className="w-2/5 px-4 py-3 font-semibold">Pain</th><th scope="col" className="px-4 py-3 font-semibold">Feature</th></tr></thead>
                <tbody>{PAIN_FEATURE.map(([pain,feature]) => <tr key={pain} className="border-t align-top"><th scope="row" className="break-words px-4 py-3 font-medium">{pain}</th><td className="break-words px-4 py-3 text-muted-foreground">{feature}</td></tr>)}</tbody>
              </table>
            </div>
          </Band>
          <Band number="04" title="Competitors">
            <div className="hidden overflow-x-auto rounded-lg border bg-card md:block">
              <table className="w-full min-w-[1060px] text-left text-xs leading-relaxed">
                <caption className="sr-only">Governance research competitors</caption>
                <thead className="border-b bg-muted/60"><tr>{["Provider", "Who it serves", "Price", "Transparency", "Verified citations", "Custom policy", "Private companies", "Retail-friendly"].map(h => <th scope="col" key={h} className="px-3 py-3 font-semibold">{h}</th>)}</tr></thead>
                <tbody>{COMPETITORS.map(([name,...cells]) => <tr key={name} className={`border-t align-top ${name === "ProxyLens" ? "bg-brand/10" : ""}`}><th scope="row" className={`px-3 py-4 font-semibold ${name === "ProxyLens" ? "text-brand" : ""}`}>{name}</th>{cells.map((cell,i) => <td key={i} className="px-3 py-4">{cell}</td>)}</tr>)}</tbody>
              </table>
            </div>
            <div className="grid gap-4 md:hidden">
              {COMPETITORS.map(([name,...cells]) => <article key={name} className={`rounded-lg border p-5 ${name === "ProxyLens" ? "border-brand/40 bg-brand/10" : "bg-card"}`}><h3 className={`font-semibold ${name === "ProxyLens" ? "text-brand" : ""}`}>{name}</h3><dl className="mt-3 space-y-2 text-sm">{["Who it serves", "Price", "Transparency", "Verified citations", "Custom policy", "Private companies", "Retail-friendly"].map((label,i) => <div key={label} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] gap-3"><dt className="text-muted-foreground">{label}</dt><dd className="break-words">{cells[i]}</dd></div>)}</dl></article>)}
            </div>
          </Band>
          <Band number="05" title="Market size">
            <div className="space-y-3">
              <article className="rounded-lg border bg-muted/50 p-5"><h3 className="text-xl font-semibold">TAM ~$1.2bn</h3><p className="mt-2 text-sm text-muted-foreground">Global proxy advisory spend, 2025 market-research estimate.</p></article>
              <article className="rounded-lg border border-brand/20 bg-brand/5 p-5 sm:ml-8"><h3 className="text-xl font-semibold">SAM ~$505m a year <Assumption /></h3><p className="mt-2 text-sm leading-relaxed text-muted-foreground">≈21,000 US SEC-registered advisers and tracked family offices × $24,000/yr Pro plan <Assumption /></p></article>
              <article className="rounded-lg border border-brand/40 bg-brand/10 p-5 sm:ml-16"><h3 className="text-xl font-semibold">SOM ~$10m ARR in 3 years <Assumption /></h3><p className="mt-2 text-sm text-muted-foreground">2% of SAM, ~420 firms <Assumption /></p></article>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">Retail pass-through voting is upside not counted.</p>
          </Band>
          <Band number="06" title="Value proposition">
            <div className="grid gap-4 sm:grid-cols-2">
              <article className="rounded-lg border bg-card p-5 shadow-soft">
                <h3 className="text-lg font-semibold">Save the cost of an analyst</h3>
                <p className="mt-4 text-sm leading-relaxed">In-house analyst $120k–$220k a year fully loaded <Assumption /></p>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">1.3× posted base pay of $90k–$170k <Assumption /> vs ProxyLens Pro ~$24,000 <Assumption /></p>
                <p className="mt-5 text-xl font-semibold text-good">Save $96k–$196k a year (80%+) <Assumption /></p>
                <p className="mt-4 text-sm leading-relaxed">Half a day to a day per company <Assumption /> vs 2–3 minutes (measured: Tesla 157s, MINISO 88s).</p>
              </article>
              <article className="rounded-lg border bg-card p-5 shadow-soft">
                <h3 className="text-lg font-semibold">Avoid the losses</h3>
                <ul className="mt-4 space-y-3 text-sm leading-relaxed text-muted-foreground">
                  <li>Enron (~$74bn estimated losses; shares $90.75 → $0.26).</li>
                  <li>Wirecard (~€24bn peak value, −99%, 30,000+ shareholders sought to join a lawsuit).</li>
                  <li>Carillion (liquidated 2018, equity wiped out).</li>
                </ul>
                <p className="mt-4 text-sm leading-relaxed">Research: strong-shareholder-rights firms beat weak ones by 8.5% a year in the 1990s (Gompers, Ishii &amp; Metrick 2003; later research found the effect faded once markets learned it, so governance risk gets priced once people can see it).</p>
                <p className="mt-5 border-l-2 border-brand pl-3 text-sm font-medium leading-relaxed">Illustration: “A $50m fund with a 2% position in a Wirecard-style collapse loses $1m: about 40 years of ProxyLens Pro.” <Assumption /></p>
              </article>
            </div>
          </Band>
          <Band number="07" title="Business model">
            <dl className="divide-y text-sm">
              {[["Free", "individuals"], ["Pro ~$2,000/month ($24k/yr)", "small funds, wealth managers, family offices"], ["Private add-on", "angels, small VC/PE"], ["Platform licence", "brokers and pass-through voting platforms"]].map(([name,who]) => <div key={name} className="grid gap-1 py-4 sm:grid-cols-[180px_1fr]"><dt className="font-semibold">{name}</dt><dd className="text-muted-foreground">{who}</dd></div>)}
            </dl>
          </Band>
          <Band number="08" title="Sources">
            <ol className="list-decimal space-y-3 pl-5 text-xs leading-relaxed text-muted-foreground">
              {SOURCE_URLS.map(url => <li key={url}><a href={url} target="_blank" rel="noreferrer" className="break-all text-brand underline underline-offset-4">{url}</a></li>)}
            </ol>
          </Band>
        </div>
      </div>
    </Shell>
  );
}