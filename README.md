# Proxylens

Build "ProxyLens", a polished, investor-grade web app that shows independent, explainable corporate governance analysis of public companies' proxy statements, for ordinary shareholders deciding how to vote. This is for a hackathon demo judged by VC investors, so it must look premium and trustworthy (think Stripe or Linear quality, a fintech feel) and work well on mobile.

DATA (important)
- Two real analysis reports are attached: TSLA.json and NVDA.json. Copy them verbatim into src/data/ and import them. Every number, quote, name and guidance shown in the app must come from these files. Do not invent, round differently or rewrite any analysis content.
- Create a TypeScript type matching the JSON shape: company_summary; board {ceo_is_chair, has_lead_independent_director, directors[] {name, role, independent, tenure_years, other_public_boards, note}}; pay {ceo_name, ceo_total_pay_usd, summary}; key_person {person, dependency_level (high|medium|low), succession_plan_disclosed, summary, evidence_quote, page, verified}; flags[] {category, severity (high|medium|low|positive), title, explanation, policy_rule, evidence_quote, page, verified}; proposals[] {number, title, board_recommendation, guidance (For|Against|Case by case), rationale, page}; score {overall, grade, weights, by_category, board_independence_pct, directors_total, directors_independent}; meta {company, ticker, form, filing_date, url, pages, model, seconds, citations_verified, citations_total}; policy[] {name, rule}.
- Put the reports in a registry keyed by ticker so more companies can be added later by dropping in another JSON.

PAGES
1. Home (/)
   - Dark navy hero with the headline "Know how your company is governed before you vote." and a subline: "ProxyLens reads a company's proxy statement from SEC EDGAR, checks it against a published governance policy, and tells you how to vote on every resolution. Every claim links to a verified quote from the filing."
   - Ticker search box. Known tickers go to /report/:ticker. Unknown tickers show a friendly inline message: "Live analysis runs on our analysis engine. Demo reports available: TSLA, NVDA."
   - Company cards for each available report: company name, ticker, a coloured grade badge, overall score, filing date, and a "number of high-risk findings" chip.
   - A "How it works" strip with 4 steps: Fetch the proxy from SEC EDGAR, AI reads it against a published policy, every quote verified against the filing, transparent score and voting guidance.
   - A "Why it matters" strip: retail investors are increasingly able to vote their own shares through pass-through voting; proxy statements run to ~100 pages; traditional proxy advisers are expensive and opaque.
2. Report (/report/:ticker)
   - Header card: a large circular grade badge (A green, B light green, C amber, D orange, E red) with "score / 100", company name, ticker, "DEF 14A filed <date> · <pages> pages", a link to the source filing on SEC EDGAR, and company_summary. Four stat tiles: Board independence %, CEO is also chair (Yes/No), Key-person risk (coloured), Citations verified (x/y with a check icon).
   - "Scores by area": horizontal bars for each by_category value, coloured green ≥80, amber 60–79, red <60, with the weight % shown next to each label.
   - "Key-person risk" card: dependency badge, person, succession plan disclosed Yes/No, summary, the evidence quote in a quote block, and a verified badge with page number.
   - "How to vote" table: #, resolution, board recommendation, ProxyLens guidance as a pill (For green, Against red, Case by case amber), rationale. On mobile turn rows into stacked cards.
   - "Findings": filter chips (All, High risk, Medium, Low, Strengths) with counts. Each finding is a card with a coloured left border by severity, severity pill, category, title, explanation, "Policy: <policy_rule>", the evidence quote, and either a green "✓ Quote verified in filing · page N" (link to meta.url) or an amber "⚠ Quote not found verbatim · check page N".
   - "Board of directors" table: name, role, independent (Yes/No), tenure, other public boards, note. Plus a line with CEO pay formatted as $X.Xbn or $X.Xm, and the pay summary.
   - "Methodology" accordion listing all policy rules, plus the scoring rules: each area starts at 100; high-risk finding −24, medium −12, low −4, strength +6 (unverified quotes count half); Board: independence below 67% −10 (below 50% −20), combined CEO/chair without a lead independent director −10; Key person: high dependency −20, medium −10, plus −10 without a disclosed succession plan; overall is a weighted average of area scores using score.weights. Also show "Analysed by <meta.model>".
3. Compare (/compare): side-by-side view of all available companies: grade, overall score, each area score, board independence, CEO/chair, key-person risk, number of Against recommendations. Highlight the better value in each row.

GLOBAL
- Top nav: ProxyLens logo (a simple lens or ring mark), links: Reports, Compare, Methodology (scrolls to or opens methodology).
- Footer: "ProxyLens is a prototype built at Code the Change, Oxford. Analysis is AI-generated from public SEC filings and is not investment advice. Always check the source filing."
- Use the Inter font, generous whitespace, subtle shadows, smooth subtle animations (bars fill on load, cards fade in). Accessible colour contrast. No login and no backend are needed for this version.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://proxylens.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/4d16ae75-0833-443a-acfc-2fa216dcdd9f).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
