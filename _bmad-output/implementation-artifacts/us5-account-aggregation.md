# US5 (Sprint 2): account aggregation, with the AMAP as intermediary

**Owner:** Bruno · **Branch:** `us5-account-aggregation` (from `main`, 26/12) · **Sprint:** 2 · **Due:** 03/01/2027
**Status:** review (implemented by the hpserver agent, 27/12; not reviewed yet by the owner). The acceptance criteria
are still **proposals**: where the client has not answered, the code follows the provisional assumptions below
(marked **provisional** in the code comments).
**Continues:** [US5 of Sprint 1](us5-amounts-and-balances.md) (calculation and carried balances, in `main`).
**Touches:** US4 payments (Jakub): a payment is today recorded on one Subscription, so it belongs to one producer.

## What the brief adds (version 2.0 of 22/12, section 1.3, US5)

> O mecanismo de pagamento deve permitir a agregação de contas, na qual a AMAP funciona como intermediário, isto
> permite reduzir os pagamentos a realizar pelos coprodutores e pela AMAP aos produtores.

The payment mechanism must allow accounts to be aggregated, with the AMAP as intermediary, which reduces the number
of payments made by the co-producers and by the AMAP to the producers. The rest of US5 is unchanged.

## Sources

| Source | What it gives |
|---|---|
| Brief v2, US5 | The sentence above |
| TP1 need N8 (client, 23/09) | "Reduce the number of payment transactions when there are several producers and co-producers" |
| TP1 FR-31, FR-32, FR-33 | Amount per co-producer broken down by producer; one payment per co-producer for several producers; payments received by each producer |
| TP1 NFR-19 (validated, E-8) | The **system** does not hold the co-producers' money (PSD2); the split is done by a licensed payment provider |
| TP1 NFR-20 (group decision C6) | The **solution** is not a commercial intermediary between producer and co-producer (AMAP Charter of Principles) |
| Interview E-8 (10/11), 1.2 | The client accepted collecting through a provider (such as Stripe) and distributing to the producers |
| TP2 domain model, open question 1 | "Do co-producers pay the producer or the AMAP, which then pays the producers?" Now answered by the brief: the AMAP |
| US5 Sprint 1, assumption A2 | Each payment counts for the producer of its subscription. **No longer holds** with aggregation |

## What exists today and what is missing

| Part | Today (`main`) | With aggregation |
|---|---|---|
| Amount a co-producer owes | Already one figure per co-producer and period, adding all producers | Same |
| Amount a producer is owed | Already one figure per producer and period, adding all co-producers | Same |
| Who a payment is made to | One Subscription, so one producer (D15, D16) | The AMAP, for the co-producer's whole period |
| What a producer has received | The payments on its subscriptions | What the AMAP paid to it |
| The AMAP's own account | Does not exist | Collected from co-producers, paid to producers, and the difference |

With C co-producers who each subscribe to P producers, there are up to C × P payments today. With aggregation there
are C payments to the AMAP and P payments from the AMAP.

## Questions for the client, with the assumption used if there is no answer

| # | Question | Provisional assumption (group decision, to record in the report) |
|---|---|---|
| Q-US5-1 | The brief makes the AMAP the intermediary; TP1 NFR-19 and NFR-20 (validated in E-8) say the system does not hold money and is not a commercial intermediary. Does the **AMAP** receive and pay in its own account, while the system only calculates and records? | Yes. NFR-19 and NFR-20 stay: they are about the system, not about the AMAP |
| Q-US5-2 | Is aggregation the only way to pay, or does each AMAP choose (NFR-24, rules per AMAP)? The brief says "deve permitir" | Each AMAP chooses; payments made to a producer in Sprint 1 keep counting |
| Q-US5-3 | When does the AMAP pay the producers: only what it has already collected, or the full amount due? | The calculation shows the amount due to each producer; the manager records what was actually paid |
| Q-US5-4 | A co-producer has a credit from one producer and a debt to another. Do they cancel out? | Yes, as in the co-producer's statement today |
| Q-US5-5 | Does the AMAP keep any amount (fee, costs)? | No |

## Proposed acceptance criteria

| # | Criterion | Source |
|---|---|---|
| AC10 | The calculation gives, per co-producer, **one** amount to pay to the AMAP for the period (all producers added, previous balance included) | Brief v2; FR-32 |
| AC11 | The calculation gives, per producer, **one** amount the AMAP pays to it (all co-producers added, previous balance included) | Brief v2; FR-33 |
| AC12 | The manager records a payment from a co-producer to the AMAP and a payment from the AMAP to a producer; both are deducted in the next calculation | Brief v2 ("pagamentos realizados") |
| AC13 | The calculation shows the AMAP's account for the period: collected, paid to producers, and the difference, carried to the next period | Brief v2 ("AMAP funciona como intermediário"); brief US5 ("saldos que transitam") |
| AC14 | The screen shows how many payments the period needs with aggregation and how many it would need without it | Brief v2 ("permite reduzir os pagamentos") |
| AC15 | Payments recorded on a subscription in Sprint 1 still count, so no balance changes when aggregation is turned on | Existing data (US4) |

AC1 to AC9 of Sprint 1 stay.

## Impact to agree with the group before coding

- **Domain model:** a payment to the AMAP and a payment from the AMAP to a producer are not the `Payment` of a
  `Subscription` (D16). Either a new class or a change to `Payment`; the AMAP gets an account statement (D13 allows
  only CoProducer or Producer). Bruno owns the domain model.
- **US4 (Jakub):** the Stripe checkout pays one subscription. One payment for the whole period changes his screen
  and service. To decide with him; out of this story unless the group says otherwise.
- **Persistence:** statements are still in memory (backlog B-07). Aggregation adds stored payments, so B-07 should
  be done with it.
- **Report:** activity diagram 6.4 and section 7.5 (Bruno); NFR-19 and NFR-20 in section 8 after Q-US5-1.

## Implementation (hpserver agent, 27/12)

Branch `us5-account-aggregation`, from `origin/us5-account-aggregation` (Bruno's draft commit on top of `main`).
Every assumption of Q-US5-1 to Q-US5-5 above is used as **provisional** (no answer from the client yet).

### How it works

| Part | What was built |
|---|---|
| Payments through the AMAP (AC12) | New `AMAPPayment`: a co-producer paid the AMAP (holder `CO_PRODUCER`) or the AMAP paid a producer (holder `PRODUCER`), for one period, with amount (`Money`), means (`CASH`, `MB_WAY`, `BANK_TRANSFER`, the same as a payment recorded in US4) and date. Recorded by a manager of the period's AMAP on a row of the statements; the screen recalculates the period right after |
| Calculation (AC10, AC11, AC15) | `calculateStatements` adds the payments through the AMAP to the co-producer's or producer's `payments`; the payments on subscriptions (US4, Sprint 1) still count. So a co-producer has **one** balance to pay the AMAP and a producer **one** balance the AMAP pays (as in Sprint 1, all producers / co-producers added, previous balance included) |
| The AMAP's account (AC13) | An `AccountStatement` whose holder is the AMAP: previous balance, period amount = collected from co-producers, payments = paid to producers, balance = money the AMAP holds. Carried to the next period like any other balance (and through the Sprint 1 A5 recalculation chain) |
| Payment counts (AC14) | Without aggregation: one per co-producer and producer they subscribed to (C × P at most); with it: C + P. A holder with only a carried balance adds one each with aggregation and, without it, the larger of the two groups (a balance is not split by producer, so that is the least number of direct payments). Stored with the calculation |
| Storage (backlog B-07, plan 3.1 "statements stored") | Calculations, statements and payments through the AMAP are in PostgreSQL (`PeriodCalculation`, `AccountStatement`, `AMAPPayment`); a restart no longer loses them. Memory only in the tests |

### Acceptance criteria → tests

| AC | Tests |
|---|---|
| AC10 | `tests/accountAggregation.test.ts` "AC10 …" |
| AC11 | "AC11 …" |
| AC12 | "AC12 …" (5 tests: 201 and list, default date, credit, 409/404, 422); `tests/access.test.ts` "… payments through the AMAP (US5 Sprint 2)" (only the AMAP's managers); frontend `src/accounts/aggregation.test.ts` (amount typed, amount suggested) |
| AC13 | "AC13 …" (2 tests, including the carry to the next period) |
| AC14 | "AC14 …" (3 tests); frontend `paymentsSaved` |
| AC15 | "AC15 …" (2 tests: same statements with and without aggregation; a payment to the farm and one to the AMAP add up) |

### REST API

| Verb and path | Answer |
|---|---|
| `POST /api/subscription-periods/:id/amap-payments` | Body `{ holder: { kind: 'CO_PRODUCER' \| 'PRODUCER', id }, amount: { cents }, method, paidOn? }` (`paidOn` defaults to today in Portugal). **201** with the payment; **404** unknown period; **409** `PERIOD_NOT_CALCULATED`; **422** `INVALID_HOLDER`, `HOLDER_NOT_IN_PERIOD`, `INVALID_AMOUNT` (not a whole number of cents above 0, above 1 000 000 €, or not EUR), `INVALID_METHOD`, `INVALID_DATE`, `DATE_IN_FUTURE` |
| `GET /api/subscription-periods/:id/amap-payments` | **200**, the period's payments through the AMAP, oldest first; **404** unknown period |
| `POST` / `GET /api/subscription-periods/:id/account-statements` | As in Sprint 1, plus `amap` (the AMAP's statement, `null` before the first calculation) and `paymentCounts: { withAggregation, withoutAggregation }` |

Only a manager of the period's AMAP may call them (rule in `src/access/policy.ts`).

### Screen

`/accounts` ("Contas e pagamentos"), same page as Sprint 1, base components of `src/ui`, PT/EN:
each row of the two tables has **Pagou à AMAP** (co-producer) or **AMAP pagou** (producer), which opens a window
(amount suggested = the balance, means, date). A new card **Conta da AMAP** explains the aggregation, shows the AMAP's
account once it is used (Q-US5-2: each AMAP chooses by using it or not), the payments with and without aggregation
and the list of payments through the AMAP. If the recalculation after saving fails, the page says the payment is
saved, so it is not recorded twice.

### Domain model: proposals for Bruno (owner of the model; `docs/tp2/diagrams/domainModel/` not changed)

1. New class **AMAPPayment** (amount: Money, method, paidAt), linked to **SubscriptionPeriod** and to **CoProducer**
   *or* **Producer** (one of the two, like D13). It is not the `Payment` of a `Subscription` (D16).
2. **AccountStatement** linked to **AMAP** as a third possible holder (extends D13): the AMAP's own account.
3. Domain model open question 1 ("Do co-producers pay the producer or the AMAP?") answered by brief v2: both are
   possible (AC15).
4. Sprint 1 assumption A2 and AC6 change meaning: a producer's `payments` are now the payments on its subscriptions
   **plus** what the AMAP paid it. The Sprint 1 story file (`us5-amounts-and-balances.md`) was not edited.

### Changes to code of other stories

- `tests/access.test.ts` (T6): one test added for the two new routes (the rules live in `policy.ts`).
- `tests/accountStatement.test.ts` (US5 Sprint 1): the "AC7 before the first calculation" test expects the two new
  fields of the answer.
- `src/server.ts`: US5 now uses the PostgreSQL repositories; `schema.prisma`: back-relations on `SubscriptionPeriod`,
  `CoProducer` and `Producer` (`prisma format` also re-aligned the `SubscriptionPeriod` block).
- US4 (Jakub) not changed: the Stripe checkout still pays one subscription (out of scope, as the impact section says).

### Code review (bmad-code-review, 27/12, 4 layers: Blind Hunter, Edge Case Hunter, Verification Gap, Acceptance Auditor)

Applied:

| # | Finding | Fix |
|---|---|---|
| R1 | Screen: if the recalculation after saving failed, the window was already closed and the error lost; the manager could record the payment twice; an answer could land on another period | The page shows "payment recorded, not recalculated" with the reason; answers for a period no longer on screen are ignored; the success message belongs to its period |
| R2 | AC14 ignored holders with only a carried balance | Counted (rule above); test |
| R3 | `AMAPPayment` could have no holder or two, a zero amount, and lose its holder on delete (`SET NULL`) | SQL `CHECK` constraints (exactly one holder, amount > 0) and `ON DELETE RESTRICT` |
| R4 | A huge amount overflowed the PostgreSQL integer (500) | 422 above 1 000 000,00 €; test |
| R5 | No test for the default payment date or the `INVALID_DATE` code | Tests added |
| R6 | AMAP statement saved with an empty name if the AMAP was missing | 404 `AMAP` instead |
| R7 | The AMAP's account was shown to every AMAP, even one not using aggregation | Shown once used (non-zero or with payments); the counts stay visible to help the AMAP choose |

### Decisions left to the owner (open)

1. **No per-AMAP switch** (Q-US5-2): aggregation is always available and an AMAP "chooses" by using it or not. AC15's
   "turned on" is read that way. A stored setting (and hiding the buttons) is possible if the group wants it.
2. **Domain model proposals** 1–4 above (AMAPPayment, AMAP as holder of an AccountStatement, A2/AC6 of Sprint 1).
3. **Correcting a wrong payment**: there is no `DELETE`/correction of a payment through the AMAP (not in the ACs). A
   typo stays and carries into later periods. Ask the client / group.
4. **Preconditions for recording** (not in AC12): the period must be calculated (409) and the holder must be in its
   statements (422), so a co-producer who subscribed after the last calculation needs a recalculation first.
5. **Payment date** is only checked against today, not against the period's dates.
6. **Amount not capped by the balance** (Q-US5-3, provisional): the manager records what was paid; paying more leaves a
   credit, as in Sprint 1.
7. **Names in the payments list**: in PostgreSQL the holder's current name is shown; the statements keep the name at
   the calculation (as in Sprint 1).
8. **No tests of the Prisma repositories** (the repository has no database test setup for any story); checked by hand
   on the development database `fairamap_us5` (save, replace, read back, payments with the holder's name).
9. **Screen not tested as a component** (no component test library in the lock file; only the helpers are tested).
10. **US4 card payment of a whole period** to the AMAP (one Stripe payment for several subscriptions) not built: it
    changes Jakub's screen and service, as the impact section says.
11. **Report**: activity diagram 6.4, section 7.5, and NFR-19/NFR-20 in section 8 (Q-US5-1) still to update.

### Files changed

| File | Change |
|---|---|
| `app/backend/prisma/schema.prisma`, `app/backend/prisma/migrations/20261227012643_us5_account_aggregation/` | Models `AMAPPayment`, `PeriodCalculation`, `AccountStatement`; CHECK constraints |
| `app/backend/src/domain/accountStatement.ts` | AMAP holder, `AMAPPayment`, `paymentCounts`, aggregation in `calculateStatements`, `recordPayment`/`listPayments`, JSON |
| `app/backend/src/repositories/inMemoryAMAPPaymentRepository.ts` | New |
| `app/backend/src/repositories/prismaAMAPPaymentRepository.ts`, `prismaAccountStatementRepository.ts` | New (PostgreSQL) |
| `app/backend/src/repositories/inMemoryAccountStatementRepository.ts` | Comment |
| `app/backend/src/routes/accountStatements.ts`, `app/backend/src/access/policy.ts` | Routes and access rules |
| `app/backend/src/app.ts`, `app/backend/src/server.ts` | Wiring |
| `app/backend/tests/accountAggregation.test.ts` | New: 14 tests, AC10–AC15 |
| `app/backend/tests/accountStatement.test.ts`, `app/backend/tests/access.test.ts` | See "Changes to code of other stories" |
| `app/frontend/src/accounts/Accounts.tsx`, `api.ts`, `messages.ts`, `accounts.css` | Screen, API client, PT/EN texts |
| `app/frontend/src/accounts/aggregation.ts`, `aggregation.test.ts` | New: helpers and 3 tests |

### Verification

- `cd app && npm test`: backend 303 tests pass (14 of them US5 Sprint 2, 1 more in `access.test.ts`), frontend 10;
  `npm run build`: backend and frontend build; `oxlint src/accounts`: no warnings.
- Migration applied on `fairamap_us5`; the server starts with the PostgreSQL repositories.
