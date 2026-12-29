# US8: basket composition on each delivery

**Owner:** Leonor · **Sprint:** 2 · **Due:** 03/01/2027
**Status:** review (implemented by the hpserver agent, 27/12; owner decisions applied on 29/12, see below; not reviewed yet). Drafted by Bruno with Claude Code, 26/12; the acceptance criteria are still **proposals** to confirm with the client.
**Touches:** US1 catalogue (Leonor), US6 deliveries (João), US2 notifications (Liane).
**Needed by:** [US7 KPIs](us7-kpis-sprint2.md) (K6) and [US9](us9-preferences-substitutions.md).

## User story (brief v2 of 22/12, section 1.3, US8)

> Como Produtor quero definir a composição de um cabaz. De notar que apesar dos coprodutores subscreverem um cabaz
> que é genérico, a sua composição pode alterar em cada entrega. A composição é fundamental para: a notificação
> adequada aos coprodutores antes das entregas; planeamento de produção com base nas entregas/vendas passadas;
> produção de KPI que acrescentam valor para produtor e gestores de AMAP.

As a Producer I want to define the composition of a basket. Co-producers subscribe to a generic basket, but its
composition may change on each delivery. The composition is needed to notify co-producers before the deliveries, to
plan production from past deliveries and sales, and to produce KPIs for producers and AMAP managers.

## Sources

| Source | What it gives |
|---|---|
| Brief v2, US8 | The story above |
| Sprint 1 plan, Q1 (professor, 02/12) | The basket content changes on each delivery date |
| Domain model D4 | Abstract Basket with one **BasketComposition per date**; each BasketLine points to a Product with a quantity |
| TP1 FR-25 | The producer publishes the basket contents before each delivery; each co-producer sees what they will collect |
| TP1 FR-35 | Automatic notifications, including a reminder before each delivery |
| TP1 FR-23 | The producer sees what is needed to plan production |
| TP1 defence, recommendation 2 | Basket broken into products, so that product KPIs can be calculated |
| Sprint 1 backlog, B-01 (MVI1) | "Basket content per delivery date" was already planned for Sprint 2 |

## What exists today and what is missing

| Part | Today (`main`) | Missing |
|---|---|---|
| Composition | One fixed list of products and quantities per basket, in the catalogue (US1) | One composition per delivery date. **The code does not follow D4 of the domain model yet** |
| Notification before a delivery | Emails exist only for the opening of a period (US2) | Email to the basket's subscribers with the composition |
| What the co-producer sees | The basket's name, description and price | The composition of each of their deliveries |
| Planning from the past | Nothing | What was delivered per product in earlier deliveries |
| KPIs | K1 and K2 | Product KPIs (K6 in US7) |

## Questions for the client, with the assumption used if there is no answer

| # | Question | Provisional assumption (group decision, to record in the report) |
|---|---|---|
| Q-US8-1 | Is the catalogue composition the usual one, used on the dates the producer did not define? | Yes: it is the default, and the producer changes it for a date when needed |
| Q-US8-2 | How long before a delivery are the co-producers notified, and how? | By email, when the producer publishes the composition of that date; no fixed number of days |
| Q-US8-3 | Can the composition change after it was published? | Yes, until the delivery; the subscribers are notified again |
| Q-US8-4 | For planning, what does the producer want to see from the past? | Quantity delivered per product and delivery date in the periods already delivered |
| Q-US8-5 | Must the products of a composition add up to the basket's price? | No: the basket keeps its own price (risk sharing, as in US5) |

## Proposed acceptance criteria

| # | Criterion | Source |
|---|---|---|
| AC1 | For a basket in its period offer, the producer defines the composition of a delivery date: products from its catalogue with quantities | Brief v2; D4 |
| AC2 | A date without its own composition uses the basket's composition from the catalogue | Q-US8-1 |
| AC3 | When the producer publishes the composition of a date, each co-producer subscribed to that basket on that date is notified with the list of products | Brief v2; FR-25; FR-35 |
| AC4 | The co-producer sees the composition of each basket delivery in their subscriptions, once published (see AC8) | FR-25 |
| AC5 | The producer sees, per product, the quantities delivered in past delivery dates | Brief v2; FR-23 |
| AC6 | Only the farm's people with the offer permission define a composition; a composition uses only that farm's products | TP1 NFR-04; D5 |
| AC7 | A composition of a date already delivered cannot be changed | US6 |
| AC8 | The co-producer never sees a draft: before publication the screen says the composition is not published; after a change they see the last published list until it is published again. A delivered date shows what applied on it | Owner decision, 29/12 |
| AC9 | The producer can put a date back to the catalogue composition, after confirming | Owner decision, 29/12 |
| AC10 | For planning, the producer sees per product what is subscribed on each date still to deliver | Brief v2; FR-23; owner decision, 29/12 |
| AC11 | The publication email says how many baskets the co-producer has on that date | Owner decision, 29/12 |
| AC12 | The producer can add up the delivered quantities of several periods (of the chosen AMAP), per product | Owner decision, 29/12 |

## Owner decisions (Leonor, 29/12/2026)

Proposals until the client answers; where they change what was built on 27/12, this section wins.

| # | Decision |
|---|---|
| 1 | A date without its own composition uses the catalogue one (kept, Q-US8-1) |
| 2 | The email is sent when the producer publishes (kept, Q-US8-2) |
| 3 | The composition can change until the delivery; **no** cut-off some days before (Q-US8-3 kept) |
| 4 | Planning also shows what is subscribed on the coming dates (AC10) |
| 5 | The composition never changes the price (kept, Q-US8-5) |
| 6 | The co-producer sees only what was published (AC8; this was the open question Q-US8-6) |
| 7 | "Restore catalogue" button (AC9) |
| 8 | The email says how many baskets (AC11) |
| 9 | Delivered quantities can be added over several periods (AC12) |

Not taken up: filtering catalogue products by "active/available" (products have no such attribute in the model).

### Implementation of 29/12

| AC | Where | Tests |
|---|---|---|
| AC4, AC8 | `ofSubscription` answers the published lines (empty before publication); the applying lines once delivered. "As minhas subscrições" shows "Composição ainda não publicada" | `basketComposition.test.ts` "AC4" (2), "AC8" (2) |
| AC9 | `DELETE …/basket-compositions/:basketId/:deliveryDateId` (farm `OFFER`); button and confirmation on `/compositions` | "AC9" (3) |
| AC10 | `GET /api/producers/:producerId/subscription-periods/:periodId/subscribed-products` (farm `OFFER`); card "Subscrito por produto" | "AC10" (2) |
| AC11 | `compositionEmail` | "AC11" (1) |
| AC12 | Period checkboxes on the delivered card, shown when the AMAP has more than one open period; `basketCompositions/totals.ts` | frontend `totals.test.ts` (1) |

Storage: `BasketComposition` keeps the producer's lines (none = catalogue) and the published lines
(`BasketCompositionLine.published`); `changedAt` was removed, "changed since published" now compares the two lists.
Migration `20261229160000_us8_published_lines` (for compositions published before it, the current lines are taken as
the published ones). Also touched: US4 `subscriptions/Subscriptions.tsx` and `messages.ts` (the "not published" text).

Backend: 448 tests pass. Frontend: 55 tests pass. Both build. Checked by hand on 29/12 against PostgreSQL: draft,
publication, restore, subscribed products, and the producer and co-producer screens (computer width, Portuguese).
Not checked: phone width, English, and AC12 on screen (the test data has one period).

## Impact to agree with the group

- **Domain model:** `BasketComposition` (basket, delivery date) as in D4; today's `BasketLine` becomes the default
  composition. Bruno owns the model; Leonor owns the catalogue code.
- **US6:** the delivered quantity is per basket; what was delivered per product follows from the composition of the date.
- **US2:** reuse the email sender; each notification should be stored (backlog B-03).
- **Report:** a new activity diagram (6.8) and section 7.8.

## Implementation (hpserver agent, Claude Code, 27/12)

Not reviewed yet by the owner. Branch `us8-basket-composition`, started from `origin/main` (Sprint 2 plan, section 4:
US8 needs US1, US3 and US6, all in `main`). Every point marked **provisional** follows the assumption of the question
table above, because the client has not answered yet.

### Provisional assumptions used

| Question | What the code does |
|---|---|
| Q-US8-1 default | The lines stored on the basket in the catalogue (US1) are its usual composition. A delivery date without its own `BasketComposition` uses them (`own: false`, badge "Do catálogo") and follows the catalogue while it changes |
| Q-US8-2 notification | One email per co-producer subscribed to that basket on that date (quantity > 0), sent when the producer publishes that date's composition (`POST …/publication`). No fixed number of days. Text in European Portuguese, as the US2 email |
| Q-US8-3 change after publishing | Allowed until the delivery. The composition is then marked "changed since published" (`changedSincePublication`, badge "Alterada depois de publicada") until the producer publishes it again, which emails the subscribers again |
| Q-US8-4 planning | Per product and delivery date: what was delivered (US6 delivered quantity) in the chosen period. Baskets are broken into products with the composition of that date; simple offers count their content; grams are added to kilos and millilitres to litres |
| Q-US8-5 price | The composition never changes the basket's price |

### What each criterion does now

| AC | Where | Tests (`app/backend/tests/basketComposition.test.ts`) |
|---|---|---|
| AC1 | `GET /api/producers/:producerId/period-offers/:periodOfferId/basket-compositions` lists every basket of the offer on each of its dates; `PUT …/basket-compositions/:basketId/:deliveryDateId` with `{ lines: [{ productId, quantity }] }` defines or replaces one date's composition (same rules as the catalogue: products of the farm, each once, in the product's unit). Screen `/compositions` ("Composição dos cabazes"), window "Alterar" | "AC1" (4) |
| AC2 | A date without its own row shows the catalogue lines (`own: false`) | "AC2" (1) |
| AC3 | `POST …/:basketId/:deliveryDateId/publication`: keeps the lines that apply (a date with no own composition keeps a copy of the catalogue one), sets `publishedAt`, emails each subscriber and answers who was told (`SENT` / `FAILED` with `NO_EMAIL_ADDRESS` or `SEND_ERROR`; a failed email does not undo the publication, as in US2) | "AC3" (4) |
| AC4 | `GET /api/subscriptions/:subscriptionId/basket-compositions` (the signed-in co-producer's own subscription, 404 otherwise). "As minhas subscrições" shows the composition under each basket line (`formatComposition`, PT/EN) | "AC4" (2); frontend `src/basketCompositions/format.test.ts` (2) |
| AC5 | `GET /api/producers/:producerId/subscription-periods/:periodId/delivered-products`: per date and product, only recorded deliveries. When US6 records a delivery, the baskets of that date that still used the catalogue keep a copy of it, so a later catalogue change does not change what was delivered. Card "Entregue por produto" on the same screen | "AC5" (3) |
| AC6 | `src/access/policy.ts`: reading, defining, publishing and the delivered figures need the farm's `OFFER` permission; another farm's product is 422 `UNKNOWN_PRODUCT`. A product used in some date's composition cannot be deleted (409 `PRODUCT_IN_USE`) | "AC6" (2) |
| AC7 | A date is delivered once the farm recorded that delivery (US6) or the date has passed (Lisbon): define and publish answer 409 `ALREADY_DELIVERED`; the screen shows "Entregue" and no buttons | "AC7" (2) |

Backend: 306 tests pass (US8: 18). Frontend: 8 tests pass (US8: 2). Backend and frontend build. The Prisma repository
was checked by hand against the development database (save twice replaces the lines in order, `publishedAt` kept,
`usesProduct`, basket deletion removes its compositions); there is no automated Prisma test in the project.

### Files changed

- Backend: `prisma/schema.prisma` (`BasketComposition`, `BasketCompositionLine`), migrations
  `20261227005147_us8_basket_composition` and `20261227010038_us8_composition_changed_at`;
  `src/domain/basketComposition.ts` (new), `src/routes/basketCompositions.ts` (new),
  `src/repositories/{inMemory,prisma}BasketCompositionRepository.ts` (new); `src/access/policy.ts` (US8 rules);
  `src/app.ts`, `src/server.ts` (wiring); `tests/basketComposition.test.ts` (new, 18 tests).
- Frontend: `src/basketCompositions/` (new: `BasketCompositions.tsx`, `api.ts`, `format.ts` with `format.test.ts`,
  `messages.ts`, `basketCompositions.css`); `src/App.tsx` (`/compositions` for the farm's people with OFFER);
  `src/ui/index.tsx` (producer menu item "Composição dos cabazes").
- Code of other stories touched (only what the criteria need):
  - US1 (Leonor): `src/domain/catalogue.ts` — the validation of basket lines moved, unchanged, into the exported
    function `basketLines`, used by the catalogue and by US8; `CatalogueService` takes an optional third argument so a
    product in a date's composition cannot be deleted. `src/domain/types.ts`: comment of `Basket` (the stored lines are
    now the usual composition; assumption A1 replaced).
  - US6 (João): `src/domain/delivery.ts` — `DeliveryService` takes an optional callback, called after a delivery is
    recorded (US8 keeps the composition of that date). Nothing else changes in US6.
  - US4 (Jakub): `src/subscriptions/Subscriptions.tsx` and `subscriptions.css` — the composition under each basket line
    of "As minhas subscrições".
  - T6: `src/repositories/{inMemory,prisma}AccessRepository.ts` — `coProducerEmail(coProducerId)`, the co-producer's
    address for the email.
- Look: no TP1 mockup has this screen; it uses the look of D05/D06 (tables, a window to edit) with the base components.

### Domain model proposal (Bruno owns the model; `docs/tp2/diagrams/domainModel` not changed)

- The code follows D4: `BasketComposition` (basket, delivery date) made of `BasketLine`s (Product × Quantity). In the
  database the lines of a date are the table `BasketCompositionLine`, because the table `BasketLine` already holds the
  basket's usual composition (catalogue); in the TypeScript domain both are the same type `BasketLine`. Proposal: say
  in the model that the Basket's own BasketLines are its **usual composition**, used on the dates without a
  BasketComposition (Q-US8-1).
- New attributes of `BasketComposition`: `publishedAt [0..1]` (when the subscribers were last told) and `changedAt`.
- The database removes a basket's compositions when the basket is deleted (only possible once it is in no period
  offer) and when a delivery date is deleted (only possible in a draft period, which has no offers). D12 says the
  model does not assume these lifecycle rules; this is only storage.

### Code review (`bmad-code-review`, 4 reviewers, 27/12)

Fixed: reading a farm's compositions (drafts included) now needs its OFFER permission (it was open to any signed-in
person); a composition changed after publishing is marked as such instead of still showing "Publicada"; a delivered
date that used the catalogue keeps that composition when US6 records it, so the delivered figures (AC5) do not change
with the catalogue; define and publish refuse a period that is not open (409 `PERIOD_NOT_OPEN`); the screen ignores
late answers after the farm or period changed, clears the old farm's data, and cannot save while the products are not
loaded; on "As minhas subscrições" one failed request hides only that subscription's compositions; tests added for a
delivery with the catalogue composition, grams added to kilos, keeping the delivered composition and reading rights.

### Open decisions for the owner

List of 27/12. Points 1, 2, 5 and 9 were decided and built on 29/12; points 3, 4, 6, 7 and 8 are unchanged.

1. **What a co-producer sees before publication.** Today they see the current composition of each date (own or
   catalogue), even if the producer saved it and did not publish it yet. Alternative: show only what was published
   (needs the published lines stored apart from the draft). To decide with the client (new question Q-US8-6).
2. **Going back to the catalogue composition.** There is no `DELETE` of a date's own composition; the producer types
   the catalogue lines again. A composition stays stored when its basket or date is later taken out of the period
   offer (US3), and then keeps its products from being deleted (409).
3. **Notifications stored (backlog B-03).** The answer to the publication says who was told, but nothing is stored:
   left for T8 (notifications).
4. **Email language.** Portuguese only, as the US2 email; persons have no language preference yet (NFR-13 for emails).
5. **Delivered figures across periods.** AC5 shows one period at a time (the periods have no "closed" status yet, so
   every open period can be chosen). Adding several periods together is not built.
6. **"Delivered" rule (AC7).** A date is closed once the farm recorded that delivery or the date has passed. On the
   delivery day itself the composition can still change until it is recorded.
7. **Two migrations** (`…005147_us8_basket_composition` and `…010038_us8_composition_changed_at`): can be merged into
   one before the merge to `main` if the group prefers.
8. **Prisma tests.** The PostgreSQL repository and `coProducerEmail` were only checked by hand; the project has no
   automated database tests.
9. **Email content.** It lists the products of one basket, not how many baskets the person gets on that date.
