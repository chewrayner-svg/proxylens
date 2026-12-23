# Accounting data layer
- Keep annual XBRL selection pure and separate from governance scoring so accounting additions cannot change governance grades.
- Cache approved SEC JSON URLs in the service-only database cache for 24 hours and reserve every accounting fetch through the shared 130 ms slot budget so concurrent accounting runs remain below eight requests per second.
- Select earliest filed annual USD values by period end, with an explicit as-of cutoff and no interpolation, so later restatements cannot leak into historical results.
- Resolve secrets inside the server-function handler and pass them into server helpers so credentials never enter client code.
- Accounting levels come only from the published thresholds in metrics.ts and events.ts; after changing one, rerun scripts/backtest-accounting.ts so the published results match the live checks.
