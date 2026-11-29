# AAPL analysis repair
- [x] Centralize model choices; migrate new public analysis to Haiku 5.5 without altering cached reports; shared Claude protocol live-tested with sample.
- [x] Build Companies House search, deterministic checks/scoring, seven-day cache, public report, DeepSeek summary, and shared 600-request/five-minute budget.
- [x] Build confidential PDF/DOCX/TXT analysis, verified citations, private-link storage, and fictional sample; file readers checked for all three formats.
- [x] Update legal pages and navigation for private-company tools.
- [x] Run real Companies House 00445790 (deepseek-flash, 4.23s end-to-end) and fictional document (claude-haiku-5-5, 36.3s, 16/16 citations); verify persisted reports and blocked anonymous document listing.
- [x] Sweep all pages and shared browser error paths: checked every page, missing-page screens, ticker search, and simulated browser errors/rejections; reviewed server fallback and database timestamp trigger without changing reports or settings.
- [x] Recover stale preview module imports with a guarded reload (4 recovery tests passed); home and report navigation verified in Chromium, Firefox, and WebKit without runtime errors.
- [x] Correct secret naming and request-time configuration.
- [x] Make retries visible, reset failed reports, and prevent concurrent runs.
- [x] Test retry and citation/scoring regressions (12 tests; fresh browser retry saved a new error).
- [x] Confirm AAPL cached report exists and renders; SEC_USER_AGENT is now saved. Original generation timing was not observed and cached reports were not rerun.
- [x] Assess durable execution: the existing job is request-bound, not durable.
- [ ] Implement durable execution (blocked: no Inngest connection is available).
# Publishing repair and relationship map
- [x] Repair blocked publish build; published /private returns 200 and renders.
- [x] Add verified network extraction, voting history, conservative entity resolution, and deterministic conflicts.
- [x] Add public network storage and interactive /map with report links and automatic builds.
- [x] Build all four: 296/299 relationship quotes verified; TSLA 5/5, AAPL 24/24, NVDA 33/35 election rows verified; TRIP withheld-only coverage has no for/against chart. Search, panels, chart presence, filters, links and phone layout checked; 80 tests passed.
- [x] Publish and confirm public /private; /map deployed, final evidence-rule corrections requested for republish.
# Model routing update
- [x] Route main reports and confidential checks to Opus with key 2 and auth/rate-limit Haiku fallback.
- [x] Route public map and elections to DeepSeek with context/error/schema fallback; update model labels and privacy.
- [x] Fresh MSFT: Opus/key 2, 107s, 15/15 citations. Fictional document: Opus/key 2, 45s, 16/16. Tesla map: DeepSeek, 28.5s, 66/112 quotes versus Haiku 37/37; elections DeepSeek 5/5. 94 tests passed; no publication requested.
# Companies House ownership correction
- [x] Classify PSCs, resolve bounded parent chains, and correct control/change rules with regression tests.
- [x] Show ownership evidence and parent-report links.
- [x] Fresh-scan 08130873 (5.3s) and 12711328 (4.5s): both A/93, no high findings; Topco's individual PSC is in the 25–50% band. Saved reports, parent navigation, and phone layout verified; not published.
# Public scoring and badge
- [x] Hide the published Lovable badge.
- [x] Apply uniform outcomes extraction, capped strengths, new weights and grade bands; display methodology and relative ranks.
- [x] Rerun AAPL, AMD, MSFT, MTCH, NVDA, TRIP and TSLA: scores 88/B, 87/B, 90/A, 86/B, 83/B, 88/B, 71/C; all 119/119 distinct citations verified. Newly cached BMBL also refreshed (68/D, 17/17) to keep the cohort on one version.
- [x] 128 tests passed; deterministic saved-score parity, all eight report outcomes/ranks, home cards, methodology and phone layouts verified. Build OK. Positioning, existing copy and DeepSeek routing unchanged; code not published.

# Custom house policy
- [x] Add verified filing facts and deterministic policy findings/votes; preserve current DeepSeek routing.
- [x] Add browser-saved presets, editor, JSON import/export and share links.
- [x] Apply active policy to reports, cards, comparison and cohort ranks; explain methodology.
- [x] Re-extract every cached public filing once; verify TSLA/TRIP preset scores and votes end-to-end.

- Verification: eight cached filings upgraded with Haiku/key 2; 153 tests pass, build OK; editor persistence/import/export/share and TSLA/TRIP presets checked on desktop/phone. Unknown/unverified facts do not trigger rules. Not published.
- [x] Claude key audit: all calls and Haiku fallbacks use the second key; overload/rate-limit fallback; test
- [x] Any listed company: search, SEC source finder, UK plc via Companies House, upload fallback, map on new sources

# Demo report UX (unpublished)
- [x] Exclude unassessed areas from all report scores and add grey Not assessed states, coverage badges and provisional grades.
- [x] Verify coverage in report/home/Compare at desktop and phone widths; 351 tests pass. Balanced TSLA C/74 (9/9), NVDA C/76 (8/8) unchanged; AAPL stays B, 83→82 (7/8, responsiveness unassessed); Kweichow provisional C/79 (3/8). Rules, deductions and weights unchanged; not published.
- [x] Normalize multilingual quote verification across all sources, retaining English compatibility.
- [x] Reverify X-KWEICHOW from the re-uploaded PDF without new analysis: 7/7 original citations; verified seven-seat board composition; Balanced A/91, high independence risk and medium trademark royalty conflict.
- [x] Add labelled English quote translations, without using translations as evidence; Kweichow translations checked in the live report, with private-capability authorization and no shared private-text cache.
- [x] Add data-derived takeaways, examples, sticky sections and focused findings to all report types.
- [x] Add accessible glossary, lens-preserving sharing and browser-print layout.
- [x] Run full tests and verify TSLA, MNSO and Gymshark at desktop/phone widths; 249 tests pass, clean build, touch/focus tooltips and existing fictional private report checked; about 10 minutes, unpublished.
