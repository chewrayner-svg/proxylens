<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## ProxyLens
- Live analysis runs in the `startAnalysis` server function (src/lib/analyze.functions.ts) with the engine in src/lib/engine/ — a TanStack server function, not a Supabase Edge Function, because this stack forbids new Edge Functions.
- Analysis remains request-bound until a durable execution service is connected; never use EdgeRuntime.waitUntil as a durability guarantee. Compare-and-swap report timestamps prevent duplicate claims and stale writers; ten minutes without progress permits an explicit restart.
- Read analysis credentials inside the server-function handler and pass them to the engine; accept the saved lowercase Anthropic key as an alias so published request-time injection works without renaming secrets.
- Public scoring is versioned and deterministic; structured outcomes require verified quotes and numeric table checks, with identical thresholds for every ticker. A finished report is a permanent cache hit: startAnalysis never re-analyses a done row automatically, so cached companies load instantly.
- Public percentiles use the full analysed-company cohort with midrank ties; compute them at display time so new reports update relative positions without rewriting saved analysis.
- Bundled reports in src/data/*.json are the fallback; database 'done' rows override them.
- Recover stale split-module import errors in the root error boundary and shared browser error/rejection listeners with one reload per minute per tab; this replaces mismatched deployment modules without creating reload loops or retrying unrelated application errors.
- Keep provider-native model choices in engine/models.ts and use the shared streamed Claude helper, with provider schema limits validated again in application code.
- Extract confidential files in the browser and pass only transient text to Claude; store generated document reports in a service-only table and authorize reads by exact random capability ID, never through a list endpoint.
- Compute Companies House flags and scores deterministically; persist public reports for seven days and claim every register request against a shared sliding-window database budget.
- Resolve corporate PSC ownership through at most three parent levels and thirteen extra budgeted requests; score individual concentration at the highest checked company, never treat corporate parent ownership as individual concentration.
- Public report read policies must match the record's company identity and public source; only empty SEC running/error records may expose progress, so unrelated report payloads stay hidden.
- Keep private report routes unnested from the tool page using trailing-underscore route filenames, so a report never renders inside the upload screen.
- Keep browser document extraction in an ordinary-named module imported from upload handlers; SSR import protection rejects `.client.*` filenames even behind dynamic imports.
- Network extraction uses the public-only DeepSeek helper with schema/context/error Haiku fallback, exact normalised-name IDs, verified-current-edge conflict rules, and public SEC-only storage; never fuzzy-match entities or use unverified edges in flags.
- Network builds save atomic proxy snapshots and one election filing per invocation, with timestamp claims and resumable progress; request-bound calls are not a durable job service.
- Load the force-graph renderer lazily behind ClientOnly and read its palette from CSS tokens so browser-only canvas dependencies never enter SSR.

- Model IDs, secret-name routing and provider options live in engine/models.ts; all Claude tasks and high-intelligence auth/rate-limit fallbacks use only the second key, and confidential analysis never imports public extraction.
- Read provider credentials with literal process.env keys inside server handlers; centralized model configuration documents the aliases, but dynamic environment-name lookup is not reliably injected in preview.

- Public house policies use versioned, quote-verified fact records, a shared pure client/server evaluator and browser-local validated policies; cached facts upgrades use timestamp claims on the existing report to prevent duplicate paid extraction and preserve original evidence and narratives.
- Public governance sources are chosen by the pure ordered finder in engine/sources.ts (recent proxy, 10-K with real Part III, 20-F, prospectus, fund documents; UK plc reports via Companies House under GB-prefixed IDs; uploads under X- IDs); long documents keep blanked pages so [[PAGE n]] verification stays aligned, and the public read policy matches each ID form to its source.
- Sector profiles derive from the SEC SIC code (engine/sector.ts); effective weights are computed at display time from the policy weights plus the sector delta so custom policies and sector emphasis compose, and zero-weight areas are neither scored nor shown.
- Report UX derives takeaways from displayed findings and votes; public sharing preserves the lens, private sharing preserves only the capability URL, and print CSS reveals all findings without changing saved analysis.
- Keep the Why page static and independent of analysis; render the competitor comparison as a table on desktop and labelled cards on mobile for readable narrow-screen content.
- Facts versions from 2 up are scoring-compatible (missing v3 sector facts default to unverified); only financials/industrial DEF 14A reports trigger paid v3 re-extraction, and missing SEC sectors are backfilled free from the submissions JSON.
- Fresh analyses save the main report as done with facts_pending_at, then add verified facts (same prompt over three parallel page slices, merged one row per field preferring verified non-null values) alongside the relationship map; the marker suppresses duplicate fact upgrades and drives polling.
- Preserve original scripts through shared exact quote normalization; retain English compatibility. Batch Claude-only translations by public report or private capability ID; never score translations or cache private evidence.
- Centralize assessed-area averaging in coverage.ts so missing evidence cannot inflate any report grade.

- The evidence panel reads the filing address and page count from the saved report, never from the caller, and rebuilds pages with the same splitting as the analysis so cited page numbers match; quotes are located on letters and digits only.
- The report's ownership map loads one company's records through getCompanyNetwork, resolves entities by exact ID, and labels unverified records; never infer ties or present a disclosed tie as wrongdoing.
