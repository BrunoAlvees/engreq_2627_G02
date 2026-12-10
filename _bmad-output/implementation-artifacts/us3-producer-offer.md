# US3: Producer offer in a subscription period

**Owner:** Leonor · **Branch:** `us3-producer-offer` (from `main` of 07/12) · **Sprint:** 1 · **Due:** 09/12/2026
**Status:** implemented on its branch, **waiting for another member's review (D9)**. The acceptance criteria and the assumptions below were derived from the brief and the domain model; **the group must confirm them**.

## User story (brief, section 1.3, item 3)

> As a Producer I want to create the offer of products in the subscription period defined by the AMAP management. For that I must be able to choose the dates on which I want to deliver products, choose from my catalogue which products I want to deliver and on which dates, and define the forms of payment and their splitting (e.g. full or in instalments).

## Domain model used

[Domain model](../../docs/tp2/diagrams/domainModel/DomainModelTP2EN.md), same names: **PeriodOffer** (what one producer offers in one SubscriptionPeriod, D7), **PeriodOfferLine** (an Offer from the catalogue, a **SimpleOffer** or a **Basket**, × delivery dates, D8) and **PaymentOption** (payment method and instalments, belongs to the PeriodOffer, D14). It uses the catalogue of **US1** (Producer, SimpleOffer, Basket) and the **SubscriptionPeriod** with its **DeliveryDates** of **US2**. D12 applies: plain associations only.

## Acceptance criteria and tests

Every criterion is covered by at least one automated test in `app/backend/tests/periodOffer.test.ts` (the `describe` blocks are named AC1 to AC9).

| # | Acceptance criterion | Test |
|---|---|---|
| AC1 | A producer creates its offer for an existing subscription period, choosing delivery dates **of that period** (a date of another period is refused, 422). The chosen dates are returned in date order. | `AC1` |
| AC2 | The producer picks, from **its own catalogue**, simple offers and baskets, and for each one the delivery dates. At least one line, at least one date per line, and a known kind (`simple` or `composite`). | `AC2` |
| AC3 | The producer defines at least one payment option; each says **when** the co-producer pays: `UPFRONT` (in full before the first delivery), `MONTHLY` with a number of **instalments** (a whole number from 2) or `PER_DELIVERY`. An unknown schedule, monthly instalments below 2, decimals or text, instalments on an upfront option and a repeated option are refused (changed 09/12, see A3). | `AC3` |
| AC3b | D18 (Bruno, 10/12): a monthly option has at most as many instalments as fit between the period's first delivery date and its end (e.g. first delivery 12/01, end 30/06: 6); more → 422 `INSTALMENTS_AFTER_PERIOD`. | `D18` in `AC3` |
| AC4 | A producer has **one offer per period** (409 if it creates a second); another producer can offer in the same period and the same producer in another period. | `AC4` |
| AC5 | Nothing foreign and nothing repeated: another producer's items are refused (422), a basket id given as a simple offer is refused, the same item twice or the same date twice in a line are refused; unknown period or producer → 404; missing `periodId` → 422. | `AC5` |
| AC6 | The period must be **OPEN** (opened by the manager in US2, which also notifies the producers): a draft period is refused (409). | `AC6` |
| AC7 | While the period is open, the producer **changes its offer** (the lines and the payment options are replaced), with the same validation; the period cannot be changed; a producer cannot edit another producer's offer (404). | `AC7` |
| AC8 | A producer lists its own offers (optionally `?periodId=`) and reads one by id; other producers' offers and unknown ids → 404. | `AC8` |
| AC9 | REST behaviour: 201 + `Location` on creation, 400 for malformed JSON. | `AC9` |

Result: `npm test` → **102 tests passing** (33 new, from US3). `npm run build` (backend and frontend) compiles without errors; `npm run lint -w frontend` shows only the *set-state-in-effect* warnings that the other screens have.

## REST resources

| Method and path | What it does |
|---|---|
| `POST /api/producers/:producerId/period-offers` | Create the offer; body `{ periodId, lines: [{ offerKind, offerId, deliveryDateIds }], paymentOptions: [{ method, instalments }] }` |
| `GET /api/producers/:producerId/period-offers[?periodId=]` | The producer's offers |
| `GET /api/producers/:producerId/period-offers/:id` | One offer |
| `PUT /api/producers/:producerId/period-offers/:id` | Replace the lines and the payment options |

Errors: 404 `NOT_FOUND`; 409 `OFFER_ALREADY_EXISTS`, `PERIOD_NOT_OPEN`; 422 `EMPTY_OFFER`, `NO_DELIVERY_DATES`, `DATE_NOT_IN_PERIOD`, `DUPLICATE_LINE`, `DUPLICATE_DATE`, `UNKNOWN_OFFER`, `NO_PAYMENT_OPTION`, `INVALID_INSTALMENTS`, `DUPLICATE_PAYMENT_OPTION`, `INVALID_FIELD`.

## The screen

`/offer` (producer area, menu "Oferta do período"), built with the base components in `src/ui`, texts in Portuguese and English with the PT/EN switch (TP1 NFR-13). The producer, the AMAP and an **open** period are chosen on the page (`?producer=&amap=&period=` opens one directly) until authentication exists (T6). A table lets the producer tick, for each catalogue item, the delivery dates; below, the payment options (method and instalments). If the producer already has an offer in that period, the screen shows it and saves changes. Mockups used for the look: D06 and D05.

### Screen redesign (Bruno, 09/12, after testing in production)

- The farm, the AMAP and the period are taken directly when there is only one; several open periods show as tabs.
- Each catalogue item (baskets first) is a row with its photo, price and its delivery dates as buttons ("Todas" /
  "Nenhuma"), instead of a table with one column per date (13 dates did not fit). A bar at the bottom sums up the
  offer (items, deliveries, payment options) and saves it; the button says "A guardar…" while saving.
- Same data and requests as before; no backend change. Leonor (US3 owner) not consulted yet.
- The "Algo correu mal" seen in production came from the server restarting during a deploy (502). The screens now
  say so ("O servidor está a reiniciar…", code `UNAVAILABLE`) instead of a generic error.

## Assumptions (not decided by the client or the group: confirm or change)

| # | Assumption | Why it is open |
|---|---|---|
| A1 | The offer can only be created or changed while the period is **OPEN**. | The brief says "in the period defined by the management" and US2 opens the period to notify the producers; the brief gives no other rule |
| A2 | **One offer per producer and period.** | The domain model has one PeriodOffer per producer and period (D7); the brief does not forbid several |
| A3 | **Changed by Bruno, 09/12:** a payment option says **when** the co-producer pays (in full before the first delivery, monthly in instalments, at each delivery), not a free-text method. Migration `20261210110000_us3_payment_schedule` turns existing options into upfront (1 instalment) or monthly. | The means of payment belongs to the platform (client, 10/11: payments through a payment provider); the schedules come from the interviews (06/10, 29/09). Domain model D14 updated. Leonor (US3) and Jakub (US4, the co-producer picks one) to be told |
| A4 | **Not built: the basket's composition per delivery date** (BasketComposition, D4). A basket line of the offer points to the basket as defined in US1 (its composition is the one stored on the basket). | Q1 was answered (the content changes on each delivery) but the brief's US3 does not ask the producer to set the composition per date. **To decide with Bruno:** does it belong to US3, to US6, or to the backlog? |
| A5 | The producer may **change the offer while the period is open**, with no limit. | Once co-producers subscribe (US4) a change could affect them; the rule belongs to US4 and is not defined |
| A6 | **No capacity** and no quantities per date in the offer. | The domain model has capacity in the Basket/AMAP only as a TP1 idea; the brief's US3 does not mention it |
| A7 | There is **no delete**: the brief asks to create the offer; a change replaces its content. | To decide with the group |
| A8 | The producer is chosen on the screen and in the address; **authorisation** (only the farm's people) waits for T6. | T6 (João) not done |
| A9 | **P6** (a producer belongs to several AMAPs, Liane's US2 proposal): US3 does not link producers to AMAPs; the producer picks the AMAP and the period on the screen. | **Decided by Bruno, 09/12** (branch `p6-producer-amap`): only an active supplier of the period's AMAP can create or change an offer (403 `NOT_AN_AMAP_SUPPLIER`). The offer screen still lists every open period: to filter it by the producer's AMAPs, use `GET /api/producers/{id}/amaps` |

## What was not verified

- The **PostgreSQL storage** (`PrismaPeriodOfferRepository`, the schema and the migration `20261208120000_us3_period_offer`, which also adds a CHECK so that a line points to exactly one catalogue item) compiles and the schema validates, but it was **not run against a real database** (Docker was not running). The automated tests use the in-memory repository. **Run `npm run db:up`, `npx prisma migrate deploy -w backend`, `npm run dev:backend`, and try the offer before relying on it.**
- `prisma format` realigned the columns of the existing models in `schema.prisma` (whitespace only).
- The screen was checked in the browser with sample data (in-memory server). Not tested on a phone.

## Code review (09/12, Bruno with AI reviewers)

Report: [us3-producer-offer-review.md](us3-producer-offer-review.md): 3 decisions needed, 5 patches, 6 defer, 15 rejected.

- **Patches applied** on branch `us3-review-fixes`:
  - P1: lines and payment options keep the order they were sent in PostgreSQL (`position` column, migration `20261209120000_us3_offer_order`).
  - P2: a test for two simultaneous creations (AC4 storage guard).
  - P3: tests assert the error codes; a PUT with the offer's own period is accepted.
  - P4: the saved message is cleared when a payment option is added.
  - P5: the PERIOD_NOT_OPEN text no longer mentions a closed period.
- **Tests:** `npm test` gives 103 passing. US3 had 24 tests (not 33 as written above) and now has 25. The backend and frontend build.
- **PostgreSQL:** the storage was run once by hand on a throwaway database: the migrations apply with no drift, the order is kept, an update replaces the rows, and `P2002` gives 409.
- **Open, for Bruno and the group:**
  - D1: no offer can be created on the deployed app until US2 step 5b.
  - D2: the basket composition per date (A4).
  - D3: an edit gives the lines and options new ids (A5, US4).
- **Status:** stays in **review** until the decisions are taken and the branch is merged.

## Files changed

- `app/backend/src/domain/periodOffer.ts` (domain and service), `app/backend/src/repositories/inMemoryPeriodOfferRepository.ts`, `app/backend/src/repositories/prismaPeriodOfferRepository.ts`
- `app/backend/src/routes/periodOffers.ts`, `app/backend/src/app.ts`, `app/backend/src/server.ts`
- `app/backend/prisma/schema.prisma`, `app/backend/prisma/migrations/20261208120000_us3_period_offer/`
- `app/backend/tests/periodOffer.test.ts`
- `app/frontend/src/periodOffers/` (`api.ts`, `messages.ts`, `PeriodOffer.tsx`, `periodOffer.css`), `app/frontend/src/App.tsx`
- `docs/tp2/sprint1_report/6_2_OfferCreationEN.md`, `docs/tp2/sprint1_report/7_3_US3ProducerOfferEN.md`, `docs/tp2/sprint1_report/img/us3_period_offer_screen.png`, `docs/tp2/sprint1_report/img/us1_catalogue_screen.png` (new screenshot of US1 with the base components)
- `_bmad-output/implementation-artifacts/sprint-status.yaml` (the line of US3), `docs/tp2/ai-usage-log.md`
- Code review (09/12): `app/backend/prisma/schema.prisma`, `app/backend/prisma/migrations/20261209120000_us3_offer_order/`, `app/backend/src/repositories/prismaPeriodOfferRepository.ts`, `app/backend/tests/periodOffer.test.ts`, `app/frontend/src/periodOffers/PeriodOffer.tsx`, `app/frontend/src/periodOffers/messages.ts`, `us3-producer-offer-review.md`, `deferred-work.md`
