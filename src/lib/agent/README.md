# ProxyLens "follow the thread" research agent

Ported from https://github.com/angbenwei/proxylens-agent, branch `agent-v1` (commit 34e4e39), written by Benwei.

- `edgar/`: SEC EDGAR toolkit (company lookup, filing lists, full-text search, documents). Uses only `fetch`.
- `agent/`: `runAgent({ ticker, seeds, budget, onStep, llm, edgar })`. It takes red flags ("seeds"), chooses which filings to search,
  and records a finding only if its quote passes a word-for-word check against a filing it actually opened.
  It never scores; ProxyLens's deterministic rules still do the judging. Each seed ends as `confirmed`, `context_added` or `nothing_found`.
- Providers: `openai-compatible` (DeepSeek `deepseek-flash`), `anthropic` (default `claude-haiku-5-5`), or `mock` (no key).
- `src/data/traces/TSLA-deepseek-real.json`: a real saved run (12 research calls, 23s, 4 verified findings) for the "Replay saved run" demo.

All credentials come in as arguments from server-only code (never `process.env` inside these folders).
