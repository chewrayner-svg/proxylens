# AAPL analysis repair
- [x] Correct secret naming and request-time configuration.
- [x] Make retries visible, reset failed reports, and prevent concurrent runs.
- [x] Test retry and citation/scoring regressions (12 tests; fresh browser retry saved a new error).
- [ ] Verify a real AAPL report and elapsed time (blocked: SEC_USER_AGENT is not saved).
- [x] Assess durable execution: the existing job is request-bound, not durable.
- [ ] Implement durable execution (blocked: no Inngest connection is available).