
## Deferred from: code review of us2-subscription-period (2026-12-07)

- AC5 and AMAP separation (NFR-22) are not enforced on the US2 routes: needs authentication and roles (T6).
- The proposals behind AC3, AC7 and the opening rule (P5, P7, Q-US2-5) are not confirmed by the group.
- Other members' files were changed (Bruno's `src/ui`, Leonor's catalogue screen, `AGENTS.md`); Leonor's agreement is not recorded.
- `PrismaSubscriptionPeriodRepository` has no automated test (needs PostgreSQL in CI and a shared contract test).
- The frontend has no automated test (no test runner): period names, weekdays, error-code texts.
- The sidebar menu does nothing; the screen depends on the address until T6.
- Concurrent opening and date changes can change an open period (check-then-act); needs a transaction with a row lock.

## Deferred from: code review of us3-producer-offer (2026-12-09)

- `PrismaPeriodOfferRepository` has no automated test (checked by hand once on a throwaway PostgreSQL database); same CI proposal as US2.
- The frontend has no automated test: US3 `onSave` (only items with dates, PUT for an existing offer) and the `err_` texts.
- Assumptions A1 to A9 of US3 are not confirmed by the group (A4 and A5 are open decisions D2 and D3 of the review).
- Any producer can offer in any AMAP's period and there is no authorisation: needs T6 and the producer-AMAP link (P6 of US2, step 5b).
- `PeriodOfferLine` catalogue foreign keys are `ON DELETE SET NULL` against a one-item CHECK: switch to `RESTRICT` when US1 gets a delete.
- The phone-width `.ui-sidebar` fix is copied in `periodOffer.css` and the US2 CSS; belongs once in `src/ui` (Bruno's).

## Deferred from: code review of us2-period-overlap (2026-12-09)

- Periods created before the no-overlap rule (Q-US2-3) may already overlap in the deployed database; any date change to either period would then return 409. Unverified: list each AMAP's periods on `fairamap.b-host.me` and check for shared days.
- Report 7.2 still says only AC1 and AC6 have automated tests; update with the final US2 status.

## Deferred from: code review of us4-co-producer-subscription (2026-12-12)

- `PrismaSubscriptionRepository` and `PrismaPaymentRepository` have no automated test (same CI proposal as US2 and US3).
- The frontend has no automated test: the US4 review patches P1, P2, P3 and P5 are checked by the build only.
- `SubscriptionLine` catalogue foreign keys are `ON DELETE SET NULL` with no CHECK: switch to `RESTRICT` when US1 gets a delete.
- Unverified: a Stripe 400 that names `mb_way` or `multibanco` for another reason (e.g. an amount limit) turns that method off until the server restarts. Check the sandbox logs.
- Check-then-act races in recording payments, cancelling and the AC8 offer lock: needs a transaction with a row lock.
