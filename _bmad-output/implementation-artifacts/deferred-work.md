
## Deferred from: code review of us2-subscription-period (2026-12-07)

- AC5 and AMAP separation (NFR-22) are not enforced on the US2 routes: needs authentication and roles (T6).
- The proposals behind AC3, AC7 and the opening rule (P5, P7, Q-US2-5) are not confirmed by the group.
- Other members' files were changed (Bruno's `src/ui`, Leonor's catalogue screen, `AGENTS.md`); Leonor's agreement is not recorded.
- `PrismaSubscriptionPeriodRepository` has no automated test (needs PostgreSQL in CI and a shared contract test).
- The frontend has no automated test (no test runner): period names, weekdays, error-code texts.
- The sidebar menu does nothing; the screen depends on the address until T6.
- Concurrent opening and date changes can change an open period (check-then-act); needs a transaction with a row lock.
