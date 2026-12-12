# Code review: US4 Co-producer subscription

**Scope:** the 7 US4 commits on `main`, `22072ad..321a532` (phase 1, phase 2 payments, order form, payment plan, Stripe fix,
deadline D17, D18) · **Reviewer:** Jakub (US4 owner), with AI reviewers · **Date:** 12/12/2026 · **Branch for the fixes:**
`fix/00000-us4-code-review` (from `main`)
**Method:** `bmad-code-review` (4 independent AI reviewers: Blind Hunter, Edge Case Hunter, Verification Gap, Acceptance
Auditor). Every finding was checked against the current code on `main` before triage. US4 was built by Bruno with Claude
Code (story file); D9 asks for a review by another member.
**Spec:** `_bmad-output/implementation-artifacts/us4-co-producer-subscription.md` (AC1 to AC10, D1 to D5, D17, D18) ·
**Diff:** `app/` only, 45 files, about 4,170 diff lines. `docs/`, the story file and the sprint status were left out.

**Result:** 12 decisions needed · 8 patches · 5 defer · 16 rejected. **The 8 patches are applied** on the fixes branch.
**Decisions (Jakub, 12/12):** D1, D5, D6 and D12 done in this sprint; D2, D3, D4, D7, D8, D9 and D10 moved to Sprint 2
(see the story's open points); D11 waits for Leonor. 288 backend tests pass (35 of them new). The backend type-checks and the frontend
builds. **The frontend changes were not checked in the browser.** 

What is good:
- Domain names follow the model (Subscription, SubscriptionLine, PaymentOption, CoProducer).
- The service owns every rule; both repositories sit behind one port.
- The REST design is consistent with US1 to US3 (201 + Location, 404 for someone else's subscription, 409, 422).
- Stripe is test-mode only, and the server never trusts the browser: it asks Stripe.
- Every rule has a PT/EN text on the screen.
- AC1 to AC10 each have a `describe` block.

## Decision needed (for Jakub / the group: not decided by the reviewer)

- [x] **[Decision D1] A co-producer can still change a paid subscription** [`src/domain/subscription.ts` `change`]
  - **The problem:** `cancel` refuses a subscription with payments (409 `SUBSCRIPTION_PAID`, "the money is the farm's"),
    but `change` does not. Someone who paid upfront can cut the lines down to one product, or switch from monthly to per
    delivery halfway through. The total then falls below what was paid, and US5 shows a credit. The story does not say
    what should happen.
  - **Options:** (a) refuse every change once there is a payment, like cancel; (b) allow a change only if the new total is
    not below what is paid; (c) keep it and accept the credit (US5 already carries it to the next period).
  - **Recommendation: (b).** It keeps the co-producer free to add things, while the farm keeps the money it was paid.
    (a) is the simplest if the group prefers.
  - **Decided (Jakub, 12/12): (b), done.** `change` refuses 409 `TOTAL_BELOW_PAID` when the new total is below what is paid or pending (a Multibanco reference counts). Adding stays free; reducing goes through the AMAP management. The callback `hasPayments` became `paidOrPending` (cents, `paidOrPendingIn` in `subscriptionPayment.ts`). PT/EN text. 2 tests.
- [ ] **[Decision D2] Two open Stripe checkouts can charge the same instalment twice** [`src/domain/subscriptionPayment.ts` `checkout`, `confirm`]
  - **The problem:** each checkout is computed from what is paid at that moment. Two tabs, or "Pay 17,67 €" and then
    "Pay everything", give two sessions that can both be paid. `confirm` records each one. The UI hides the credit
    (`Math.max(0, remaining)`).
  - **Options:** (a) store the open session when it is created and refuse (or reuse) a second one; (b) expire the earlier
    open session at Stripe when a new one starts; (c) accept it as a credit for US5 and show the credit on the screen.
  - **Recommendation: (b)** if the Stripe sandbox allows it (one API call); otherwise (c) for Sprint 1.
  - **Moved to Sprint 2 (Jakub, 12/12), together with D3.** Both need the checkout session stored when it starts (a new table and a migration). Option (b), expiring the earlier session, is then one Stripe call. Until then, a double payment shows up as a credit in US5.
- [ ] **[Decision D3] A card payment is recorded only if the browser comes back from Stripe** [`subscriptionPayment.ts`, `Subscriptions.tsx`]
  - **The problem:** if the tab is closed or the network drops after Stripe has charged, no Payment is recorded. Paid
    Multibanco references are found only when the co-producer or the management opens their screen. US5 statements do not
    ask Stripe, so a reference paid at the ATM is missing until then. The story names a webhook as an open point, but
    only for Multibanco.
  - **Options:** (a) a Stripe webhook (`checkout.session.completed`, `checkout.session.async_payment_succeeded`), which
    needs a public URL and a signing secret on the server; (b) store the session id at checkout and check open sessions
    in `refreshPending` and before US5 calculates; (c) leave it for Sprint 2 and say so in the report.
  - **Recommendation: (b)** for Sprint 1, because it needs no new server configuration; (a) in Sprint 2.
  - **Moved to Sprint 2 (Jakub, 12/12):** option (b) on the same stored sessions as D2; the webhook (a) after it. Patch P3 already lets a failed return be retried by reloading the page.
- [ ] **[Decision D4] An expired Multibanco reference may stay PENDING forever** [`stripeGateway.ts` `findCheckout`, `refreshPending`]
  - **The problem:** the code forgets a reference when the session's status is `expired`. With Stripe, a session whose
    Multibanco voucher was issued is already `complete`. When the voucher expires, the session most likely stays
    `complete` / `unpaid`, so the payment stays PENDING. The amount is then never due again, and cancel is blocked. Not
    verified: the test uses a fake Stripe.
  - **To settle it:** let a Multibanco test voucher expire in the sandbox and read the session and its PaymentIntent.
  - **Options:** (a) also read the PaymentIntent (status `canceled`, or the voucher's `expires_at`) in `findCheckout`;
    (b) let the management remove a PENDING reference by hand.
  - **Moved to Sprint 2 (Jakub, 12/12):** first the sandbox check, by whoever holds the Stripe key on the server (Bruno), then (a).
- [x] **[Decision D5] The order form shows a monthly amount that is not the real plan** [`frontend/src/subscriptions/OrderForm.tsx` `paymentDetail`, `optionLabel`]
  - **The problem:** the form shows `Math.round(total / instalments)` and "In 3 monthly instalments". The server rounds up
    and caps the number of instalments at the period's end (D18). A co-producer whose first delivery is late is told
    "3 × X" and then gets 2 larger instalments.
  - **Options:** (a) copy the server's rule into the form (round up, and cap by the period end, which the offers answer
    would have to include); (b) have the server send the plan for each option with the offers.
  - **Recommendation: (b).** There is then one rule, in the domain, and the form cannot drift from it.
  - **Decided (Jakub, 12/12): (b), done in a light form.** The server keeps the one rule (`instalmentCount` in `periodOffer.ts`, used by the payment plan). The offers answer gives each monthly option its real number of instalments for every possible first delivery date (`instalmentsByFirstDelivery`). The form uses it for the label and rounds up like the server. "My subscriptions" shows the number of instalments of the subscription's own plan. A full preview call on every quantity change was not needed. 2 tests.
- [x] **[Decision D6] Saving several farms at once can half-succeed** [`OrderForm.tsx` `save`]
  - **The problem:** the farms are saved one after the other. If the second fails, the first is saved. After patch P1 the
    form shows the error, but it still thinks the first farm is not subscribed. Confirming again gives 409
    `ALREADY_SUBSCRIBED` for it.
  - **Options:** (a) after an error, reload "my subscriptions" while keeping the unsaved quantities of the farms that
    failed; (b) one API call that saves every farm in one transaction; (c) say in the error which farms were saved.
  - **Recommendation: (a).** It is a frontend change only.
  - **Decided (Jakub, 12/12): (a), done.** After a save that only partly succeeds, the form says which farms were saved, loads "my subscriptions" again and keeps the unsaved quantities of the other farms, so confirming again only sends those. PT/EN text. Frontend only, not tested automatically (no test runner).
- [ ] **[Decision D7] What happens to subscriptions of a farm that stops supplying the AMAP (P6)**
  - **The problem:** the offer disappears from the list and changing it answers 404, but the subscription still counts in
    US5 and US7 and keeps its payment plan. "My subscriptions" shows it without the farm's name or an edit link.
  - **Options:** (a) keep it as a commitment (show it normally, read-only); (b) end it and let the management settle the
    money; (c) refuse to deactivate a farm that has subscriptions in an open period. This is a question for the client.
  - **Moved to Sprint 2 (Jakub, 12/12): question for the client** (interview), then the rule.
- [ ] **[Decision D8] Payments recorded by the management keep no author and cannot be corrected** [`subscriptionPayment.ts` `record`]
  - **The problem:** a payment entered by hand keeps only its amount, method and day, not who recorded it or when. A wrong
    entry cannot be undone. It also blocks the co-producer from cancelling (`SUBSCRIPTION_PAID`).
  - **Options:** (a) store `recordedBy` and `recordedAt` and add "remove a recorded payment" for the management;
    (b) Sprint 2 backlog item.
  - **Moved to Sprint 2 (Jakub, 12/12):** option (a), in the same migration as D9.
- [ ] **[Decision D9] `Payment.method` and `Payment.status` are free text in the database** [`schema.prisma`, `prismaPaymentRepository.ts`]
  - **The problem:** AGENTS.md asks for enums, not strings, where a domain type exists. `PaymentSchedule` already is a
    Prisma enum. `toPayment` quietly turns an unknown value into STRIPE / PAID.
  - **Options:** (a) Prisma enums with a migration (checks the data already on the server); (b) leave it and record it.
  - **Moved to Sprint 2 (Jakub, 12/12):** option (a), with D8, checking the data on the server first.
- [ ] **[Decision D10] Two US4 rules depend on optional constructor callbacks** [`PeriodOfferService`, `SubscriptionService`]
  - **The problem:** "an offer with subscriptions cannot change" (AC8) and "a paid subscription cannot be cancelled" are on
    only because `app.ts` and `server.ts` pass a callback. The default is `async () => false`. Leaving one out still
    compiles and every test passes.
  - **Options:** (a) make both parameters required. This changes how the US1, US3 and US6 tests build the services
    (other members' files). (b) Leave it.
  - **Moved to Sprint 2 (Jakub, 12/12):** option (a), once Leonor (US1, US3) and João (US6) agree to the change in their tests.
- [ ] **[Decision D11] A producer who saves an offer with subscriptions sees "Something went wrong"** [`frontend/src/periodOffers/messages.ts`]
  - **The problem:** US4 added 409 `OFFER_HAS_SUBSCRIPTIONS`, but the US3 screen has no text for it.
  - **Fix ready:** add `err_OFFER_HAS_SUBSCRIPTIONS` in PT and EN, for example "Esta oferta já tem subscrições: já não
    pode ser alterada." / "This offer already has subscriptions: it can no longer be changed." The file is Leonor's
    (US3), so it was not changed without her agreement.
  - **Open (Jakub, 12/12): ask Leonor.** The text above is ready; apply it if she agrees.
- [x] **[Decision D12] Amounts under 0,50 € cannot be paid through Stripe** [`subscriptionPayment.ts` `checkout`]
  - **The problem:** Stripe refuses a charge under 0,50 € in EUR, and the co-producer gets the generic "payment service
    refused" text. This can happen after a partial payment recorded by the management.
  - **Options:** (a) refuse it before calling Stripe, with a clear message ("pay it to the farm"); (b) add it to the
    next payment.

  - **Decided (Jakub, 12/12): (a), done.** A checkout under 0,50 € answers 409 `BELOW_PAYMENT_MINIMUM` before Stripe is called, with a PT/EN text ("pay it to the farm at the delivery"); the management records it. 1 test.
## Patch (clear fix): applied

- [x] **[Patch P1] A failed save showed "Subscription saved"** [`frontend/src/subscriptions/OrderForm.tsx`]
  - **The problem:** after an API error, `save` called `onSaved()`, which goes to "My subscriptions?saved=1". The error was
    never seen, and the toast said it was saved.
  - **Source:** Blind Hunter, Edge Case Hunter.
  - **Fix:** after an error the form stays on screen with the error. Saving several farms at once is decision D6.
- [x] **[Patch P2] "+" lowered quantities that differ per date** [`OrderForm.tsx` `Stepper`]
  - **The problem:** when a product has different quantities on different dates, the stepper shows "varies". Pressing
    "+" set every date to 1, so a 3 became a 1.
  - **Source:** Edge Case Hunter.
  - **Fix:** "+" is disabled while it shows "varies" ("−" already was). Quantities are then changed per date.
- [x] **[Patch P3] Coming back from Stripe** [`frontend/src/subscriptions/Subscriptions.tsx`, `api.ts`, `messages.ts`]
  - **The problem:** the session id was removed from the address before the server had recorded the payment. If that
    call failed, the payment could not be recorded again. A Multibanco reference not paid yet said "Payment of X
    recorded. Thank you!".
  - **Source:** Edge Case Hunter.
  - **Fix:** the address is cleared only after the payment is recorded, so reloading the page tries again. This is safe
    because recording is idempotent per session. A PENDING answer shows "Multibanco reference created. The payment counts
    once it is paid…" (PT/EN).
- [x] **[Patch P4] Stripe not answering gave 500 and broke the screens** [`src/payments/stripeGateway.ts`, `src/domain/subscriptionPayment.ts`]
  - **The problem:** a network failure, or any Stripe answer other than 200 or 404 when reading a session, threw a plain
    error, so the API answered 500. Cloudflare may replace a 500 with its own page. Because `summary()` asks Stripe about
    pending references, "My subscriptions" and the management's payments list failed completely whenever Stripe was down.
  - **Source:** Blind Hunter, Edge Case Hunter.
  - **Fix:** every Stripe failure answers 503 `PAYMENT_PROVIDER_ERROR`, which already had a PT/EN text. While refreshing
    pending references, a Stripe failure keeps the reference PENDING, so the screens still load.
- [x] **[Patch P5] The payments screen kept an old error** [`frontend/src/payments/Payments.tsx`]
  - **The problem:** after one failed load, the error stayed above data that loaded correctly later.
  - **Source:** Edge Case Hunter.
  - **Fix:** a list that loads clears the error.
- [x] **[Patch P6] Missing tests** [`tests/subscription.test.ts`, `tests/stripeGateway.test.ts`, new `tests/calendarDate.test.ts`]
  - **The problem:** several acceptance criteria and safety rules had no test, so removing them broke nothing.
  - **Source:** Verification Gap, Acceptance Auditor, Blind Hunter.
  - **New tests:**
    - AC1: a farm that no longer supplies the AMAP (P6) is left out, and subscribing to its offer gives 404.
    - AC5: an offer of another period gives 404. The old test used an unknown id.
    - AC5: a DRAFT period gives 409 `PERIOD_NOT_OPEN`.
    - AC7: moving a subscription to another farm's offer gives 422 `INVALID_FIELD`.
    - FR-17: a deadline given at opening is stored; a wrong one gives 422 and the period stays a draft.
    - AC10: Stripe down, the screens still load.
    - Stripe: `findCheckout` maps paid, pending, expired and open, returns undefined on 404, and answers 503 otherwise;
      a network failure gives 503.
    - `paymentGatewayFromEnv`: a live key never turns payments on.
    - `addMonths` and `monthlyInstalmentsBy`: month end, leap year, new year.
  - **Checked:** the Stripe tests fail on `main` without P4.
- [x] **[Patch P7] Comments above the wrong code** [`calendarDate.ts`, `subscriptionPeriod.ts`, `prismaSubscriptionPeriodRepository.ts`, `subscription.ts`, `types.ts`]
  - **The problem:** US4 inserted new functions between existing comments and the code they describe. For example, the
    `DateRange` comment sat above `addMonths`, and the "two simultaneous open requests" comment above
    `setSubscriptionDeadline`.
  - **Fix:** each comment is moved back to its code, unchanged. The `DomainError` status comment is no longer a run-on
    sentence listing 503 twice.
- [x] **[Patch P8] Texts and CSS of the old design** [`frontend/src/subscriptions/messages.ts`, `subscriptions.css`]
  - **The problem:** 13 PT/EN texts and 15 CSS rules of the first design (grid and modal, one farm at a time) were no
    longer used.
  - **Fix:** removed after checking that nothing uses them.

## Defer

- [x] **[Defer] The Prisma repositories of US4 have no automated test** [`src/repositories/prismaSubscriptionRepository.ts`, `prismaPaymentRepository.ts`] — deferred: same as US2 and US3, needs PostgreSQL in CI.
- [x] **[Defer] The frontend has no automated test** — deferred: patches P1, P2, P3 and P5 are checked only by the build (no test runner); check them in the browser before merging.
- [x] **[Defer] `SubscriptionLine` catalogue foreign keys are `ON DELETE SET NULL` with no CHECK** [`schema.prisma`] — deferred: same as the US3 deferral. Today US1 has no delete that reaches them; switch to `RESTRICT` when it does.
- [x] **[Defer] A Stripe refusal that mentions `mb_way` or `multibanco` turns that method off until the server restarts** [`stripeGateway.ts` `createCheckout`] — deferred (maybe-false): it depends on the exact text of Stripe's errors. To settle it, look in the sandbox logs for 400s that name a method for another reason, such as an amount limit.
- [x] **[Defer] Check-then-act races** (two managers recording at once, a payment between cancel's check and its delete, a subscription between AC8's check and the offer update) — deferred: unlikely for the pilot. Same as the US2 deferral (needs a transaction with a row lock).

## Rejected

- **Any signed-in person can read a period's offers.** False by design: `policy.ts` says Sprint 1 does not hide data between signed-in people yet (NFR-04 backlog). Only money data is restricted.
- **Cancel does not check that the period is open.** False: a period is only DRAFT or OPEN, and a subscription exists only in an open period.
- **A PUT on the deadline without `date` removes it.** Fixed on `main` by Liane's review (a563d35).
- **A delivery date added before the deadline.** Fixed on `main` by Liane's review (a563d35).
- **Prices are not frozen when subscribing.** Rejected here because the story decides it: "values are the current catalogue reference prices". If a farm changes a price, the totals and the plans change. Worth raising with the group, since changing it means changing the story.
- **For a few cents, the monthly plan has fewer instalments** (5 cents in 4 instalments gives 3). Low: totals are euros, never a few cents.
- **The Stripe return address comes from the Host header when `APP_URL` is unset.** Low: production sets `APP_URL` (`docker-compose.prod.yml`); only local runs use the Host header.
- **Amounts like "1.234,56" are not read on the payments screen.** Low: the error asks for a valid amount; subscription totals are far below 1000 €.
- **The form uses the browser's `confirm()` to leave a farm.** Low: the text is translated, and no new colours or buttons are added.
- **`DUPLICATE_LINE`, `INVALID_FIELD`, `INVALID_SCOPE` and `INVALID_METHOD` have no screen text.** Low: the screens cannot send those requests.
- **The deadline form shows "Could not save" for most errors.** Low: the only refusal the form can cause is the one it explains.
- **A deadline in the past is accepted.** Low: it is the management's choice (it closes subscriptions at once).
- **With no delivery dates, the deadline error speaks of the first delivery.** Low: a period cannot open without dates.
- **Opening with a deadline is two writes.** Low: a failure between them is very unlikely, and the new test checks the result.
- **An expired reference blocks cancel until the screen is reloaded.** Low: the screen always loads the summary first, which refreshes. Decision D4 covers the real problem.
- **Liane's US2 files were changed by US4.** Not a code fix. The story says "tell her", and Liane has since reviewed the deadline herself (a563d35).
