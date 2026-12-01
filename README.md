# ProxyLens

**Institutional-grade governance research, for small and medium asset managers.**

Live: https://proxylens.lovable.app · Pitch deck: https://proxylens-deck-d5ky.vercel.app

ProxyLens reads a company's filings (proxy statements, 10-Ks, 20-Fs, prospectuses, fund filings, UK annual
reports and Companies House records), checks them against a published governance policy, and gives a grade,
the biggest risks and the evidence behind each. Every finding quotes the filing word for word, and the quote
is checked against the source before it can affect a grade.

## What's in the app

- **Reports** (`/report/:ticker`): grade, key takeaways, scores by area, key-person risk, findings with
  verified quotes, the board, and the methodology. Works for any US-listed company.
- **Relationship map** (`/map`): directors and executives across companies, with conflicts and shared board seats.
- **Methodology & lens** (`/methodology`): the published rules, and a lens you can adjust
  (Balanced, Founder-friendly, Strict stewardship or your own).
- **Private companies** (`/private`): Companies House ownership chains, filing discipline and founder dependency.
- **Follow the thread**: a research agent that searches other SEC filings for evidence behind each red flag.
  The agent gathers; the fixed rules judge. Code in `src/lib/agent` (ported from
  [angbenwei/proxylens-agent](https://github.com/angbenwei/proxylens-agent)).
- **Backtest** (About page): 10 companies that later blew up against 30 peers, scored as of before the news.

## Stack

TanStack Start, React, Tailwind, Supabase (Lovable Cloud), three.js for the home-page scene. Models: Claude for
the main reading, DeepSeek for cheaper agent steps. Built with Lovable and Claude Code; this repo syncs two-way
with the Lovable project on `main`.

*Prototype. AI-generated analysis of public filings, not investment advice. Always check the source filing.*
