# Story 1.4: US4 Co-producer subscription

Status: review

Owner: Jakub. Built 10/12 by Bruno with Claude Code, because US4 blocked US5, US6, US7 and the demo
(no US4 code in the repository yet). Jakub to review.

## Story

"As a Co-producer I want to subscribe to the offer created by the Producers, choosing the products and the
quantities I want to receive on each date, and the form and splitting of the payment from the options
available." (brief, Sprint 1)

## Decisions (Bruno, 10/12)

- D1: one form with every farm of the period (mockup D10 / M06, "replaces the Google Forms"; Bruno, 10/12,
  after finding the first version, one farm at a time in a window, not intuitive): each product with its photo,
  price and a − n + quantity per delivery, "different quantities per date" when needed, how to pay each farm,
  and a summary with the total and one confirm button.
- D2: one subscription per co-producer and farm offer; changing it replaces its lines.
- D3: free change or cancel until the subscription's first delivery; after that, only the AMAP management
  (interviews 10/11). The management approval itself is phase 3 (Sprint 2 if there is no time).
  Refined by D17 (below): when the period has a subscription deadline, nothing changes after it.
- D4: payments with Stripe Checkout in test mode (interviews 10/11: the client accepts a provider such as
  Stripe). Phase 2, see below.
- D5 (US3 assumption A5): once an offer has subscriptions the farm can no longer change it
  (409 `OFFER_HAS_SUBSCRIPTIONS`).
- Values use the price agreed when the offer was subscribed (Leonor, 29/12, replaces "current catalogue reference
  prices" of 10/12; D19). US5 and US7 use the same. To be confirmed with Bruno and Jakub.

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
10. AC11 a later catalogue price change does not change a subscription; an offer subscribed afterwards gets the new
    price (added 29/12; migration `20261229000000_subscription_line_price` gives existing lines the current price).

## Phase 2: payments (10/12)

- Stripe sandbox "FAIR-AMAP" (test mode), created by Bruno's request in his Stripe account; nothing copied from
  the existing live account.
- Methods: card (Apple Pay and Google Pay inside it), MB WAY, Multibanco reference (Bruno, 10/12), fixed in the
  code with `allowed_payment_method_types`.
- Each payment is the next amount due under the chosen option: upfront = everything still due; monthly = one
  instalment (total / instalments, rounded up; the last one takes the rest); per delivery = the next delivery.
- Recorded when the co-producer comes back from Stripe, after the server asks Stripe (never trusts the browser);
  one payment per checkout session. A Multibanco reference stays PENDING until Stripe says it is paid (checked
  again when the co-producer opens their subscriptions; no webhook); an expired one is forgotten.
- US5 counts only PAID payments. A subscription with payments can no longer be cancelled by the co-producer
  (409 `SUBSCRIPTION_PAID`).
- Configuration: `STRIPE_SECRET_KEY` (test key only; with no key or a live key, paying is off and the button is
  hidden) and `APP_URL`, in the server's environment only (the repository is public).
- Tests AC10 with a fake Stripe (218 tests pass). Not yet tried against the real Stripe sandbox: the key is only
  on the server, so the first real payment is tried on the published app.

## Payment plan, paying everything and payments outside the app (Bruno, 10/12)

- D18 (Bruno, 10/12): no instalment is due after the period's end; a subscription whose first delivery is late in
  the period gets fewer, larger instalments (at least one). US3 already limits the option to what fits from the
  period's first delivery.
- Due dates per option: upfront = the total by the first delivery; monthly = n equal instalments (rounded up, the
  last takes the rest), the first by the first delivery and then the same day of each following month; per
  delivery = the value of each delivery, on that day. A payment not made by its date is OVERDUE from the next day.
- The co-producer sees the plan ("Instalment 1 of 3 · by 15/12 · Overdue"), the next or late payment, and pays the
  next one or everything still due (`scope: ALL`).
- The AMAP management has a new screen "Co-producer payments" (`/payments`, look of mockup D08): every subscription
  of the open period with total, paid and status (paid / to pay by a date / overdue), a filter for the late ones,
  and "Record payment" for money paid to the farm outside the app (cash, MB WAY to the farmer, bank transfer).
  Traces to TP1 FR-33 (Must: status per co-producer, late payments; management records payments made outside the
  platform) and mockup D08; recorded as domain model decision D16 (refines D14) and in the Sprint 1 plan (2.2).
- Stripe: a payment method not active in the Stripe account (e.g. MB WAY) made Stripe refuse the whole checkout and
  the app showed a generic error. The server now leaves that method out and tries again; any other refusal
  answers 503 `PAYMENT_PROVIDER_ERROR` with a clear text (not 502: Cloudflare replaces it with its own page).
- First real test on the published app (10/12): every checkout failed with Stripe 400. The sandbox logs showed the
  cause: the account's API version (2026-11-18) no longer accepts `payment_method_types`; the request now sends
  `allowed_payment_method_types`.
- After "Confirm subscription" the co-producer goes to "My subscriptions", where the next step (paying) is.
- Not done (not in the brief): email reminders before a due date; preferences or allergies in the subscription
  (not in the domain model: a question for the client).
- Database: `Payment.method` and an optional `checkoutSessionId`, migration `20261210190000_us4_payment_plan`.
- Tests: AC10 plan, overdue, pay everything, recorded payments (validation, 403, 404, US5 counts them) and the
  Stripe fallback (`tests/stripeGateway.test.ts`): 230 tests pass.

## Subscription deadline (Bruno, 10/12; domain model D17)

Bruno: "como os produtores conseguem planear corretamente a entrega" if co-producers change until the first delivery?
The TP1 SRS already asks for it: FR-17 (Must) a subscription deadline per cycle, FR-20 (Should) apply it; interview
06/10: "orders until the 4th, first delivery on the 7th".
- The AMAP management sets, changes or removes it on the period screen (US2), in a draft or open period; it must
  be before the first delivery date (422 `DEADLINE_AFTER_FIRST_DELIVERY`). It can also be given when opening.
- On the deadline day everything is still allowed; from the next day subscribe, change and cancel answer 409
  `SUBSCRIPTIONS_CLOSED`. The co-producer sees the date in the form's introduction and, after it, a notice and a
  locked form.
- Without a deadline, the D3 rule stays (until the day before the subscription's first delivery).
- Not built: the per-producer change rules before each delivery (FR-20, e.g. bread until Sunday) and the request
  the management approves after the deadline (phase 3).
- Files: `subscriptionPeriod.ts` (attribute, `setSubscriptionDeadline`), both period repositories, migration
  `20261210210000_us4_subscription_deadline`, `subscription.ts` (`requireBeforeDeadline`), routes and policy;
  frontend `subscriptions/SubscriptionDeadline.tsx`, one line in `subscriptionPeriods/SubscriptionPeriods.tsx` and
  one optional field in `subscriptionPeriods/api.ts` (US2, Liane's: tell her).

## API

| Method | Path | Answer |
|---|---|---|
| GET | /api/subscription-periods/{id}/period-offers | the farms' offers to subscribe to |
| PUT | /api/subscription-periods/{id}/subscription-deadline | AMAP management; `{date}` or `{date: null}`; 200 with the period (D17) |
| GET | /api/subscription-periods/{id}/my-subscriptions | the signed-in co-producer's, with value |
| POST | /api/subscription-periods/{id}/subscriptions | 201 + Location /api/subscriptions/{id} |
| PUT | /api/subscriptions/{id} | 200 |
| DELETE | /api/subscriptions/{id} | 204 |
| POST | /api/subscriptions/{id}/checkout | 201 with the Stripe page to go to and the amount (body: scope NEXT or ALL) |
| POST | /api/subscriptions/{id}/payments | 201, records the payment Stripe confirms (body: checkoutSessionId) |
| GET | /api/subscription-periods/{id}/subscriptions | AMAP managers: every subscription with its plan and payments |
| POST | /api/subscription-periods/{id}/subscriptions/{subscriptionId}/payments | AMAP managers: 201, records a payment made outside the app (amount, method, paidOn) |

## Files

- Backend: `src/domain/subscription.ts`, `src/routes/subscriptions.ts`,
  `src/repositories/inMemorySubscriptionRepository.ts`, `src/repositories/prismaSubscriptionRepository.ts`,
  `findCoProducer` in both access repositories, rules in `src/access/policy.ts`, `PeriodOfferService` (A5),
  wiring in `src/app.ts` and `src/server.ts` (US5 and US7 now read the real subscriptions).
- Database: models `Subscription` and `SubscriptionLine`, migration `20261210150000_us4_subscriptions`.
- Tests: `tests/subscription.test.ts` (21 tests; 210 in total pass).
- Frontend: `src/subscriptions/` (Subscriptions.tsx, OrderForm.tsx, api.ts, messages.ts, subscriptions.css), routes
  `/coproducer` and `/coproducer/mine` in `App.tsx`, menu paths in `src/ui/index.tsx`.

## Checked in the browser (10/12, in-memory demo data)

Subscribe to a farm (grid, "same on all", payment option with its amount), see "My subscriptions" with the
total, change the subscription, PT/EN, phone size. Cancel is covered by the tests (it asks for confirmation).

## Code review (Jakub, 12/12)

`us4-co-producer-subscription-review.md`: 8 patches and 4 decisions applied on branch `fix/00000-us4-code-review`
(288 tests pass), 5 deferred.
- D1: once something is paid (or a Multibanco reference is pending), a change cannot bring the total below it:
  409 `TOTAL_BELOW_PAID`. Adding is still free; reducing goes through the AMAP management.
- D5: the offers answer gives each monthly option its real number of instalments per first delivery date
  (`instalmentsByFirstDelivery`, D18), so the form shows the plan the server makes (`instalmentCount`, one rule).
- D6: a save that only partly succeeds says which farms were saved and keeps the others' unsaved quantities.
- D12: a payment under 0,50 € (Stripe's minimum) answers 409 `BELOW_PAYMENT_MINIMUM` before Stripe is called; it is
  paid to the farm and recorded by the management.

## Open points

Moved to Sprint 2 by the review (Jakub, 12/12; details and options in the review file):
- Store each Stripe checkout session when it starts (new table, migration). On it: expire the earlier open session
  when a new one starts, so an instalment cannot be paid twice (review D2); find payments whose browser never came back
  from Stripe, and check them before US5 calculates (D3); a webhook after that.
- Multibanco reference that expires: check in the Stripe sandbox what the session says, then read the PaymentIntent
  (D4). Needs the Stripe key on the server (Bruno).
- Payments recorded by the management: who recorded it and when, and removing a wrong one (D8); `Payment.method` and
  `status` as database enums in the same migration (D9).
- The AC8 and "paid" rules as required constructor parameters, so the composition cannot leave them out (D10); changes
  the US1, US3 and US6 tests: ask Leonor and João.
- Question for the client: what happens to the subscriptions of a farm that stops supplying the AMAP during a period
  (D7).
- Waiting for Leonor: the PT/EN text for `OFFER_HAS_SUBSCRIPTIONS` on her US3 screen (D11), ready in the review file.

Open before the review:

- Phase 3: management approval to change or leave after the first delivery (Sprint 2 if no time).
- A webhook would confirm Multibanco payments without waiting for the co-producer to open the screen.
