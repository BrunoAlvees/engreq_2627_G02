# US5: Amounts to pay and to receive, with balances carried over

**Owner:** Bruno · **Branch:** `us5-amounts-and-balances` (from `main`, 08/12) · **Sprint:** 1 · **Due:** 11/12/2026
**Status:** done: API, domain, tests and manager screen done on 08/12 by the hpserver agent (Claude Code); `main`
merged in (P-2), reviewed by Bruno with Claude Code and merged into `main` on 09/12. Persistence (PostgreSQL) and the
link to real subscriptions wait for US4 (A1, A6): until then the calculation in production has no subscriptions.
**Depends on:** US2 subscription periods (in `main`), US3 producer offer (Leonor, not started), US4 co-producer
subscription and payments (Jakub, no branch on 08/12), T6 authentication and roles (João, to do).

## User story (brief, section 1.3, US5)

> Como Gestor da AMAP quero poder despoletar o cálculo dos valores a pagar pelos Co-produtores e dos valores a
> receber pelos Produtores, tendo em conta as subscrições realizadas e os pagamentos realizados. No cálculo dos
> valores a pagar/receber devem ser considerados saldos que transitam de períodos anteriores.

As an AMAP Manager I want to trigger the calculation of the amounts to be paid by the Co-producers and of the
amounts to be received by the Producers, taking into account the subscriptions and the payments made. The
calculation must consider the balances carried over from previous periods.

## Sources and decisions already taken

| Source | What it gives US5 |
|---|---|
| Brief, US5 | The story above: the manager triggers it; subscriptions and payments made; balances carried over |
| [Sprint 1 plan](../../docs/tp2/Sprint1PlanEN.md), Q4 | Amounts are based on the **subscribed** quantities and the **payments made** |
| Plan, Q3 (group, 08/12) | Differences between delivered (US6) and subscribed quantities **do not** change the amounts (risk sharing, FR-26). Balance = subscribed value − payments, carried to the next period |
| Plan, section 2.1 | **Price** = catalogue **reference price** of the SimpleOffer or Basket; subscribed value of a SubscriptionLine = subscribed quantity × reference price |
| [Domain model](../../docs/tp2/diagrams/domainModel/DomainModelTP2EN.md) D9, D10, D13, D15 | Subscribed and delivered quantity in the SubscriptionLine; the **AccountStatement** carries the balance; it belongs to one **CoProducer** *or* one **Producer** for one **SubscriptionPeriod**; a Subscription is for one producer's **PeriodOffer** |
| TP1 NFR-13, NFR-14 | Screen in Portuguese and English; money as "32,00 €" |

## Domain model used

| Class | Owner | How US5 uses it |
|---|---|---|
| **SubscriptionPeriod** | US2 (in `main`) | The period being calculated; its AMAP and status; the previous/next open period of the same AMAP |
| **PeriodOffer**, **PaymentOption** | US3 (not started) | Not read directly: the Subscription already says which Producer it is for (D15). The chosen PaymentOption (full or instalments) does not change the amount due, only when it is paid |
| **Subscription**, **SubscriptionLine**, **Payment** | US4 (not started) | Read through the port `SubscriptionSource` (A1): subscribed quantity × reference price per line; sum of payments per subscription |
| **CoProducer**, **Producer** | US4 / US1 | Holders of the statements (id and name) |
| **AccountStatement** | **US5** | One per holder and period: previous balance, period amount, payments, final balance |
| **Money** | US1 (`domain/types.ts`) | Euro cents as integers; in a balance it may be 0 or negative (a credit) |

**Calculation** (pure functions in `app/backend/src/domain/accountStatement.ts`):

- line value = round(subscribed quantity × reference price cents);
- for a **CoProducer**: period amount = Σ value of all their subscriptions (any producer); payments = Σ their payments;
- for a **Producer**: period amount = Σ value of the subscriptions to it; payments = Σ payments on those subscriptions;
- **balance = previous balance + period amount − payments**. Positive = still to pay (co-producer) / still to
  receive (producer); 0 = settled; negative = credit (paid more than due).

## Acceptance criteria

Each has at least one automated test in `app/backend/tests/accountStatement.test.ts` (test names start with the AC).

| # | Criterion | Source |
|---|---|---|
| AC1 | The AMAP Manager triggers the calculation of an **open** period; the answer (201) has one AccountStatement per CoProducer and one per Producer with a subscription in that period | Brief; D13 |
| AC2 | The period amount is Σ subscribed quantity × reference price, in cents (rounded per line); a co-producer's subscriptions to several producers add up | Q4; plan 2.1 |
| AC3 | The payments made are deducted: balance = previous balance + period amount − payments; paying more leaves a negative balance (credit) | Brief; Q3 |
| AC4 | The final balance of each holder in the **previous open period** of the same AMAP is its previous balance; a holder with a non-zero balance and no new subscription still gets a statement | Brief ("saldos que transitam"); D10; A4 |
| AC5 | Delivered quantities (US6) do not change any amount | Q3 |
| AC6 | Each Producer's statement has the value subscribed from it and the payments on its subscriptions | Brief; D13; D15; A2 |
| AC7 | The manager can read the statements of a period (200); before the first calculation the lists are empty; an unknown period is 404 | Brief ("consultar" implied by the screen) |
| AC8 | 409 when the period cannot be calculated: it is a draft (`PERIOD_NOT_OPEN`) or the previous open period was not calculated (`PREVIOUS_PERIOD_NOT_CALCULATED`) | A3, A4 |
| AC9 | Calculating again replaces the period's statements (e.g. after new payments), without duplicates (200), and recalculates in order the later open periods that were already calculated, so their carried balances stay right | A5 |

"Only the AMAP Manager of that AMAP" is not tested yet: it waits for authentication and roles (T6), as US2 AC5.
422 (`INVALID_SUBSCRIPTION`, `INVALID_PAYMENT`) is raised by the pure functions for a quantity, price or payment
≤ 0 coming from US4 (tested at the domain level); the POST has no body, so the client itself cannot send a 422.

## Assumptions (none adds a requirement; A2 and A5 confirmed by Bruno on 08/12, the others provisional)

| # | Assumption | Why |
|---|---|---|
| A1 | US4 is not in `main`, so US5 reads subscriptions through a port (`SubscriptionSource`) with only the fields it needs: co-producer, producer, lines (subscribed quantity, delivered quantity, reference price), payments. Until US4's adapter exists, the source is in memory (filled by the tests; empty in production) | Agent rules: no Prisma models named Subscription/SubscriptionLine/Payment before US4 is in `main` |
| A2 | Each payment of a Subscription goes to the producer of that subscription (D15). Who actually collects the money (the producer, or the AMAP that then pays the producers) is open question 1 of the domain model; it does not change the amounts. **Confirmed by Bruno on 08/12 (P-1)**; the client question stays open and is written in report section 7.5 | Simplest reading of D15; domain model open question 1 |
| A3 | Only **OPEN** periods are calculated; a draft has no subscriptions. Drafts are skipped when looking for the previous/next period | US2 has only DRAFT and OPEN (US2 P2) |
| A4 | "Previous period" = the open period of the same AMAP with the closest earlier start date. To keep the chain right, the previous one must be calculated first (409 otherwise) | Brief: balances "transitam de períodos anteriores" |
| A5 | A period can always be recalculated (payments keep coming in); the later periods already calculated are then recalculated in order with the new balances. **Changed after the code review (08/12)**: the first version refused (409) once the next period was calculated, but then a period opened between two calculated ones could never be calculated. **Confirmed by Bruno on 08/12 (P-1)** | Every carried balance stays equal to the final balance of the period before |
| A6 | AccountStatements are kept **in memory** until US4 is in `main`; then they move to PostgreSQL (`AccountStatement` model and migration) | Agent rules: Prisma persistence only once US4 is in `main` |
| A7 | The chosen PaymentOption (full or instalments) does not change the amount due in the period; instalment due dates and "late" status (mockup D08 "Em atraso") are not in the brief's US5 and stay out | Do not add what the brief does not ask |

## REST API

| Verb and path | Answer |
|---|---|
| `POST /api/subscription-periods/:id/account-statements` | **201** + `Location` on the first calculation, **200** when it replaces one; body: the statements (`{ periodId, calculatedAt, coProducers: [...], producers: [...] }`); **404** unknown period; **409** `PERIOD_NOT_OPEN` / `PREVIOUS_PERIOD_NOT_CALCULATED`; **422** invalid subscription/payment data (quantity, price or payment ≤ 0, or not in euros) |
| `GET /api/subscription-periods/:id/account-statements` | **200**, same shape (`calculatedAt: null` and empty lists before the first calculation); **404** unknown period |

Each statement: `{ id, holder: { kind: 'CO_PRODUCER' | 'PRODUCER', id, name }, previousBalance, periodAmount, payments, balance }`,
money as `{ cents, currency: 'EUR' }`.

## Screen

`/accounts` (React, `app/frontend/src/accounts/`), manager sidebar item "Contas e pagamentos" (already in `src/ui` NAV).
Look of mockups D08 (payments table) and D12 ("Por coprodutor" table); content from AccountStatement only.
The manager picks the AMAP and an open period (only open periods are listed; temporary until T6), presses
**Calcular valores** (or **Recalcular**, with confirmation) and sees two tables, **A pagar pelos coprodutores** and **A receber pelos produtores**, with
previous balance, period amount, payments, final balance, a status badge (Por pagar / Por receber, Saldado, Crédito for a co-producer or Recebido a mais for a producer)
and totals. PT/EN switch. A notice says that subscriptions cannot be recorded yet (US4): remove it when US4 feeds the calculation.

## Technical notes (why it is built this way)

- **Pure functions** (`lineValue`, `subscriptionValue`, `paidAmount`, `calculateStatements`) do the arithmetic, so
  every rule can be tested without a server or database. The service only checks the period and stores the result.
- **Integer cents** everywhere; one rounding per line (a quantity × price can have half cents).
- The service reads periods through US2's repository port (only `findPeriod` and `listPeriods`), so US2's code is
  not changed. `createApp` shares one in-memory period repository between US2 and US5 by default.
- Periods are ordered by start date, then end date, then id, so "previous" and "next" never change between calls.
- A holder's name is taken from the current subscriptions (a co-producer renamed between periods shows the new name).

## Code review (bmad-code-review, 08/12, hpserver agent; 4 layers: Blind Hunter, Edge Case Hunter, Verification Gap, Acceptance Auditor)

Applied (patch):

| # | Finding | Fix |
|---|---|---|
| R1 | A period opened between two calculated periods could never be calculated (409 both ways) | Recalculation cascades to the later calculated periods (A5, AC9); `LATER_PERIOD_CALCULATED` removed; 2 tests |
| R2 | Currency of prices and payments was not checked | Not EUR → 422; test |
| R3 | Recalculation answered 201 although it creates nothing new | 201 the first time, 200 afterwards |
| R4 | A renamed holder kept the old name; ordering not stable for equal names/start dates | Current name wins; sort by name then id; periods by start, end, id; test |
| R5 | Tests did not cover invalid prices, the sort, the producer carry-over | 3 tests added/extended |
| R6 | Screen: draft periods offered; a late answer could show another period's tables; date/time always in pt-PT; ids not URL-encoded; "Crédito" also for producers | Only open periods; answers for another period ignored; locale follows PT/EN; `encodeURIComponent`; "Recebido a mais" for producers |

Deferred (recorded, not fixed now):

- Statements are in memory in production (A6): a restart loses them; recalculate from the first open period. Goes with the PostgreSQL step after US4.
- Check-then-act race if two managers calculate neighbouring periods at the same moment (needs a transaction with PostgreSQL).
- `createApp({ periods })` without `accounts` gives US5 its own empty period repository (tests only; production passes both).
- 422 is used for invalid data that comes from US4's store, not from the request (the POST has no body); review when US4's adapter exists.
- US1's `Money` comment says `cents > 0`; US5 uses the same type with 0 or negative cents in balances. The file is Leonor's (`domain/types.ts`): to agree with her.
- No frontend tests (no test runner, as US1/US2); the sidebar does nothing until T6 (as US2).

## Files changed

| File | Change |
|---|---|
| `app/backend/src/domain/accountStatement.ts` | New: US5 domain (types, pure functions, service, JSON shape) |
| `app/backend/src/repositories/inMemoryAccountStatementRepository.ts` | New: statements in memory |
| `app/backend/src/repositories/inMemorySubscriptionSource.ts` | New: temporary source of subscriptions (A1) |
| `app/backend/src/routes/accountStatements.ts` | New: REST routes |
| `app/backend/src/app.ts`, `app/backend/src/server.ts` | Wire the US5 service (shared period repository) |
| `app/backend/tests/accountStatement.test.ts` | New: 23 tests, AC1 to AC9 |
| `app/frontend/src/accounts/*` | New: manager screen, API client, PT/EN texts, layout CSS |
| `app/frontend/src/App.tsx` | `/accounts` → US5 screen |

## Verification

- `cd app && npm test`: 101 tests pass (23 of them US5); `npm run build`: backend and frontend build; `oxlint src/accounts`: no warnings.
- Production wiring checked by hand on the development database (08/12): draft period → 409 `PERIOD_NOT_OPEN`, read before calculation → 200 with empty lists, unknown period → 404 (test AMAP and period deleted afterwards).

## Merge of `main` (P-2) and review by Bruno (09/12, Claude Code)

**Merge:** `main` (US3, P6, T6, US1/US2 changes) merged into this branch. The conflicts in `app.ts`, `server.ts` and
`App.tsx` were resolved keeping both sides: US5 shares the period repository with US2, US3 and T6; `/accounts` became
a screen of the role-based `App.tsx` (shown to people who manage an AMAP); the sidebar item "Contas e pagamentos"
opens it; the AMAP list shows only the AMAPs the signed-in person manages; the "until T6" notice was removed. The US5
tests use `tests/openAccess.ts` like the other story tests.

**Review** (diff `main...us5-amounts-and-balances`: domain, routes, repositories, screen, wiring):

| # | Finding | Result |
|---|---|---|
| B1 | T6 refuses any change without a rule, so after the merge the POST answered 403 to everyone | Patch: rule in `src/access/policy.ts`, only a manager of the period's AMAP; test in `access.test.ts` (401 / 403 / allowed) |
| B2 | Reading the statements was open to any signed-in person (farms, co-producers of other AMAPs): it is what each person owes or is owed | Patch: GET has the same rule as POST (only the AMAP's managers); tested. Revisit when a co-producer or a producer should see its own statement (backlog, NFR-04) |
| B3 | The screen showed "Algo correu mal" for 403, 401 and a server restart (502) | Patch: `err_FORBIDDEN`, `err_UNAUTHENTICATED`, `err_UNAVAILABLE` in PT/EN, 502–504 → `UNAVAILABLE` as in US2/US3 |
| B4 | The route comment said authorisation waits for T6 | Patch: points to the T6 rule |
| B5 | A draft period earlier than periods already calculated can be opened later (US2 only forbids overlaps). Until it is calculated, recalculating the earlier period stops at it, and the later calculated periods keep the balances carried before it | Defer: calculating the new period cascades and fixes every later period (A5); write it in the screen's help if the group sees it in practice |
| B6 | Checked and fine: integer cents, one rounding per line, previous balance only from the previous **open** period, open periods only DELETE/PATCH as drafts (US2), so a calculated period cannot vanish or move | — |

Result: `npm test` 180 passing (23 US5 + 1 US5 access test); `npm run build` backend and frontend. Not checked in
the browser (sign-in needs the database).

## Screen redesign (10/12, Bruno with Claude Code)

Asked by Bruno after testing the screen on the published app ("faz as melhorias"). Only the screen changed
(`app/frontend/src/accounts/Accounts.tsx`, `messages.ts`, `accounts.css`); API, domain and tests unchanged.

| Before | Now |
|---|---|
| Two notices on top of each other (no subscriptions; not calculated + the whole formula) | Before the calculation one card "Este período ainda não foi calculado" with the button; the formula under "Como é calculado?" (closed by default) |
| "Calcular valores" in the page header, far from the period it acts on | The button sits in that card; after the calculation, "Recalcular valores" next to a "Calculado em …" badge |
| No overview of the result | Two figures on top: still to be paid by co-producers and still to be received by producers (positive balances only; a credit is not money owed), with how many owe |
| Two large cards "Sem extratos neste período" while there are no subscriptions | One notice that explains why (US4) |
| AMAP choice shown even to the manager of one AMAP; period to choose by hand | AMAP choice only for someone who manages several; the latest open period is chosen first (as the KPI screen) |

Checked in the browser (local, in-memory data of the Sprint Review demo): not calculated → card; second period first →
"Calcule primeiro o período anterior"; first period → 23,00 € to pay (Luisa), 16,00 € to receive (BioGoods), Ana
−7,00 € credit; second period → balances carried (23,00 €, −7,00 €, 16,00 €); empty result → one notice; PT/EN.

## Next steps

1. When US4 is in `main`: adapter from its Subscription/SubscriptionLine/Payment to `SubscriptionSource`;
   `AccountStatement` Prisma model and migration; remove the "no subscriptions yet" notice.
2. ~~When T6 is in `main`: only the AMAP Manager of the period's AMAP may calculate and read (403 otherwise).~~
   Done on 09/12 (see "Review by Bruno").
3. Report: activity diagram 6.4 and section 7.5 drafted on 09/12 (`docs/tp2/sprint1_report/6_4_AmountsAndBalancesEN.md`, `7_5_US5AmountsAndBalancesEN.md`); screenshots still to take.
