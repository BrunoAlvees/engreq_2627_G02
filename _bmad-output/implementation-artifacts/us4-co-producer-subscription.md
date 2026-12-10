# Story 1.4: US4 Co-producer subscription

Status: review

Owner: Jakub. Built 10/12 by Bruno with Claude Code, because US4 blocked US5, US6, US7 and the demo
(no US4 code in the repository yet). Jakub to review.

## Story

"As a Co-producer I want to subscribe to the offer created by the Producers, choosing the products and the
quantities I want to receive on each date, and the form and splitting of the payment from the options
available." (brief, Sprint 1)

## Decisions (Bruno, 10/12)

- D1: the screen shows one farm's offer at a time (a card per farm, a window with the quantity grid).
- D2: one subscription per co-producer and farm offer; changing it replaces its lines.
- D3: free change or cancel until the subscription's first delivery; after that, only the AMAP management
  (interviews 10/11). The management approval itself is phase 3 (Sprint 2 if there is no time).
- D4: payments with Stripe in test mode (interviews 10/11: the client accepts a provider such as Stripe).
  Phase 2, not in this version: `payments` stays empty in the US5 port.
- D5 (US3 assumption A5): once an offer has subscriptions the farm can no longer change it
  (409 `OFFER_HAS_SUBSCRIPTIONS`).
- Values are the current catalogue reference prices (US5 uses the same).

## Acceptance criteria (tests/subscription.test.ts)

1. AC1 the co-producer sees the offers of the open period of their AMAP, per farm (only farms that supply
   the AMAP, P6), with items, prices, dates and payment options.
2. AC2 subscribing: quantities per delivery date and a payment option; 201 with Location; one per farm (409).
3. AC3 only items and dates of that offer, whole quantities from 1, no duplicates, no date that is today
   or passed (422).
4. AC4 the payment option is one of that offer (422).
5. AC5 only a co-producer of the period's AMAP (403), signed in (401); unknown period or offer 404.
6. AC6 the co-producer reads only their own subscriptions.
7. AC7 change or cancel until the first delivery, then 409 `SUBSCRIPTION_LOCKED`; someone else's: 404.
8. AC8 US3 offer with subscriptions cannot change (409).
9. AC9 the subscriptions feed US5 (amounts to pay and receive) and US7 (K2).

## API

| Method | Path | Answer |
|---|---|---|
| GET | /api/subscription-periods/{id}/period-offers | the farms' offers to subscribe to |
| GET | /api/subscription-periods/{id}/my-subscriptions | the signed-in co-producer's, with value |
| POST | /api/subscription-periods/{id}/subscriptions | 201 + Location /api/subscriptions/{id} |
| PUT | /api/subscriptions/{id} | 200 |
| DELETE | /api/subscriptions/{id} | 204 |

## Files

- Backend: `src/domain/subscription.ts`, `src/routes/subscriptions.ts`,
  `src/repositories/inMemorySubscriptionRepository.ts`, `src/repositories/prismaSubscriptionRepository.ts`,
  `findCoProducer` in both access repositories, rules in `src/access/policy.ts`, `PeriodOfferService` (A5),
  wiring in `src/app.ts` and `src/server.ts` (US5 and US7 now read the real subscriptions).
- Database: models `Subscription` and `SubscriptionLine`, migration `20261210150000_us4_subscriptions`.
- Tests: `tests/subscription.test.ts` (21 tests; 210 in total pass).
- Frontend: `src/subscriptions/` (Subscriptions.tsx, api.ts, messages.ts, subscriptions.css), routes
  `/coproducer` and `/coproducer/mine` in `App.tsx`, menu paths in `src/ui/index.tsx`.

## Checked in the browser (10/12, in-memory demo data)

Subscribe to a farm (grid, "same on all", payment option with its amount), see "My subscriptions" with the
total, change the subscription, PT/EN, phone size. Cancel is covered by the tests (it asks for confirmation).

## Open points

- The unit in a simple offer's name shows the code ("1 DOZEN"), as the catalogue stores it.
- Phase 2 Stripe (test mode) and phase 3 management approval after the first delivery.
