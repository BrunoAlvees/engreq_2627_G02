# US9: products a co-producer prefers not to receive, and their substitutes

**Owner:** Jakub (Sprint 2 plan, section 7) · **Sprint:** 2 · **Due:** 05/01/2027
**Status:** review (implemented by the hpserver agent, 27/12; not reviewed yet by the owner). Drafted by Bruno with Claude Code, 26/12; the acceptance criteria are still **proposals** to confirm with the client.
**Depends on:** [US8](us8-basket-composition.md): preferences only matter once a basket has products per delivery.

## User story (brief v2 of 22/12, section 1.3, US9)

> Como coprodutor quero poder definir quais os produtos que prefiro não receber num determinado tipo de cabaz e os
> quais os produtos que podem ser usados como substituição.

As a co-producer I want to define which products I prefer not to receive in a given type of basket, and which
products can be used instead.

## Sources

| Source | What it gives |
|---|---|
| Brief v2, US9 | The story above |
| TP1 FR-19 (Must) | The co-producer records exclusions (allergies, intolerances, dislikes); the producer records the substitution made |
| TP1 NFR-06 | Allergies and intolerances are health data: explicit consent, visible only to the producers who deliver to that co-producer, never on printed sheets |
| TP1 FR-23 (Could) | The producer sees aggregated preferences and exclusions to plan the next cycle |
| Domain model D11 and open question 4 | Exclusions were left out of Sprint 1 and asked to the client |
| Sprint 1 backlog, 3.2.2 | "Exclusions and allergies per co-producer" was Backlog (not planned). Brief v2 moves it into Sprint 2 |

The brief differs from FR-19 in one point: in the brief the **co-producer** names the substitutes; in FR-19 the
**producer** records the substitution made. Both can hold: the co-producer says what is acceptable, the producer
records what was done.

## What existed before this story

Nothing: no class, route or screen (see "Implementation" below for what exists now).

## Questions for the client, with the assumption used if there is no answer

| # | Question | Provisional assumption (group decision, to record in the report) |
|---|---|---|
| Q-US9-1 | "Tipo de cabaz": is the preference set per basket of the catalogue, valid for every delivery, or per subscription? | Per co-producer and basket, valid for every delivery until changed |
| Q-US9-2 | Is it a preference the producer tries to follow, or a guarantee? | A preference: the producer sees it and decides (the brief says "prefiro") |
| Q-US9-3 | Must a substitute be a product of the same producer? | Yes, from that producer's catalogue |
| Q-US9-4 | Is the reason recorded (allergy, dislike)? | No reason is stored, so no health data is kept (NFR-06) |
| Q-US9-5 | Does a substitution change the price? | No: the basket keeps its price |
| Q-US9-6 | Until when can the co-producer change the preferences for a delivery? | Until the producer publishes the composition of that date (US8) |

## Proposed acceptance criteria

| # | Criterion | Source |
|---|---|---|
| AC1 | For a basket they subscribed to, the co-producer marks products of that producer they prefer not to receive | Brief v2; FR-19 |
| AC2 | For each product marked, the co-producer may choose one or more substitute products of the same producer | Brief v2 |
| AC3 | When defining the composition of a date (US8) and when delivering (US6), the producer sees which subscribers prefer not to receive a product of that composition, and their substitutes | Brief v2; FR-19 |
| AC4 | The producer sees, per product, how many subscribers prefer not to receive it | FR-23 |
| AC5 | A co-producer's preferences are seen only by that co-producer and by the people of the farm that delivers the basket | NFR-04; NFR-06 |
| AC6 | The co-producer can change or remove a preference | Brief v2 ("definir") |

## Impact to agree with the group

- **Domain model:** a new class linking CoProducer, Basket, the Product not wanted and its substitute Products (Bruno).
- **US4 (Jakub):** the preferences are set from the co-producer's subscriptions screen.
- **US6 (João):** the delivery screen shows them; recording the substitution actually made (FR-19) is a candidate for MVI1.
- **Report:** a new activity diagram (6.9) and section 7.9.

## Implementation (hpserver agent, Claude Code, 27/12)

Not reviewed yet by the owner. Branch `us9-preferences-substitutions`, started from `us8-basket-composition` (Sprint 2
plan, section 4: US9 needs US8). Every point marked **provisional** follows the assumption of the question table above,
because the client has not answered yet.

### Provisional assumptions used

| Question | What the code does |
|---|---|
| Q-US9-1 per basket | An `Exclusion` belongs to the co-producer (CoProducer = membership of one AMAP) and the basket, not to one subscription (as the TP1 domain model says: "Exclusions belong to the co-producer, not to a single subscription"). It is set from a subscription that has that basket and is valid for every delivery until changed, also in later periods |
| Q-US9-2 preference | Nothing is enforced: the farm sees the exclusions and decides. The window says so ("É uma preferência: o produtor vê-a e decide") |
| Q-US9-3 same farm | The excluded product and its substitutes must be products of the basket's farm (422 `UNKNOWN_PRODUCT`) |
| Q-US9-4 no reason | No reason is stored, and the window asks not to give one, so no health data is kept (NFR-06) |
| Q-US9-5 price | Nothing touches prices |
| Q-US9-6 deadline | **Not built** (see open decision 1): a change applies at once to every date not delivered yet |

### What each criterion does now

| AC | Where | Tests (`app/backend/tests/exclusion.test.ts`) |
|---|---|---|
| AC1 | `GET /api/subscriptions/:subscriptionId/exclusions` lists each basket of the co-producer's own subscription with the farm's products to choose from and the exclusions saved; `PUT /api/subscriptions/:subscriptionId/exclusions/:basketId` with `{ exclusions: [{ productId, substituteProductIds }] }` sets them (replaces the list). A basket not in the subscription is 404. Screen: "As minhas subscrições", link "Produtos que prefiro não receber" on each subscription with a basket, window with one tick per product | "AC1" (3) |
| AC2 | `substituteProductIds` per excluded product, in the order chosen: products of the same farm, not the product itself, not repeated, not a product also excluded (422 `INVALID_SUBSTITUTE` / `DUPLICATE_PRODUCT`). In the window, ticking a product shows the other products to tick as substitutes | "AC2" (2) |
| AC3 | Composition screen (US8): `GET /api/producers/:producerId/period-offers/:periodOfferId/exclusions` gives, per basket and date, the subscribers of that date who exclude a product of that date's composition, with their substitutes (`excluded`), shown under the composition in the table ("Prefere(m) não receber: Cebola: Luisa Marques (em vez: Cenoura)"); and every exclusion of that date's subscribers (`subscribersExclusions`), so the window "Alterar" warns while the producer picks the products. Delivery screen (US6): `GET /api/producers/:producerId/subscription-periods/:periodId/deliveries/:deliveryDateId/exclusions` gives, per co-producer line with a basket, the excluded products of that date's composition (own or catalogue, US8) and their substitutes, shown under the line in the delivery window | "AC3" (2), "AC3 (continued)" (1); frontend `src/exclusions/format.test.ts` (2) |
| AC4 | Same composition resource: `counts` per basket, how many co-producers subscribed to that basket in the offer exclude each product (most excluded first). A cancelled subscription no longer counts. Card "Preferências dos coprodutores" on the composition screen | "AC4" (2) |
| AC5 | `src/access/policy.ts`: the co-producer reads and changes only their own subscriptions' exclusions (404 for anyone else's); the farm reads them with OFFER (composition) or DELIVERIES (delivery); the AMAP's managers, other farms and farm people without those permissions get 403; another farm's delivery of the same date shows none of them; the co-producer's view of the compositions (US8) shows no other co-producer | "AC5" (3) |
| AC6 | `PUT` again changes the list; `PUT` with `[]` or `DELETE /api/subscriptions/:subscriptionId/exclusions/:basketId` (204) removes them. The window can be opened again at any time, also after the first delivery | "AC6" (1) |

Backend: 320 tests pass (US9: 14). Frontend: 10 tests pass (US9: 2). Backend and frontend build. The Prisma repository
was checked by hand against the development database (replace keeps the order of the products and substitutes,
replacing again removes the old ones, deleting a product removes it as a substitute, deleting the basket removes its
exclusions); there is no automated Prisma test in the project.

### Files changed

- Backend: `prisma/schema.prisma` (`Exclusion`, `ExclusionSubstitute`), migrations `20261227010513_us9_exclusions` and
  `20261227011304_us9_exclusion_indexes`; `src/domain/exclusion.ts` (new), `src/routes/exclusions.ts` (new),
  `src/repositories/{inMemory,prisma}ExclusionRepository.ts` (new); `src/access/policy.ts` (US9 rules);
  `src/app.ts`, `src/server.ts` (wiring); `tests/exclusion.test.ts` (new, 14 tests).
- Frontend: `src/exclusions/` (new: `ExclusionsModal.tsx`, `api.ts`, `format.ts` with `format.test.ts`, `messages.ts`,
  `exclusions.css`).
- Code of other stories touched (only what the criteria need):
  - US8 (`src/domain/basketComposition.ts`): the private `linesOn` is now the public `linesOf` (unchanged), so US9
    reads the composition of a date. `src/basketCompositions/BasketCompositions.tsx`: the exclusions under each
    composition, the warning in the window "Alterar" and the card with the counts (AC3, AC4).
  - US6 (João): `src/deliveries/Deliveries.tsx`: the exclusions under each co-producer's basket line in the delivery
    window (AC3). Nothing else changes in US6.
  - US4 (Jakub): `src/subscriptions/Subscriptions.tsx`: the link that opens the window (AC1).
  - The US9 requests on the US6 and US8 screens fail quietly: if they fail, the screen works as before.
- Look: no TP1 mockup has these parts; they use the base components (Modal, Table, Card, Button) and the ticks of the
  period offer screen (US3).

### Domain model proposal (Bruno owns the model; `docs/tp2/diagrams/domainModel` not changed)

- New class **Exclusion** (TP1 glossary: "A product a co-producer does not want to receive"): CoProducer 1 — * Exclusion
  * — 1 Basket; Exclusion * — 1 Product (the one not wanted); Exclusion * — 0..* Product {ordered} (substitutes, same
  Producer as the Basket). No attribute for the reason (NFR-06). In the database the substitutes are the table
  `ExclusionSubstitute`.
- The **Substitution** actually made by the producer (FR-19, second half) is not modelled: candidate for MVI1, as the
  story's "Impact" section says.
- Storage only (D12): an exclusion is removed when its basket, product or co-producer is deleted.

### Code review (`bmad-code-review`, 4 reviewers, 27/12)

Fixed: the US9 requests no longer block the composition screen (US8) or the opening of a delivery (US6) when they
fail; the window "Alterar" of a composition warns about the exclusions of that date's subscribers while the producer
picks the products (AC3 "when defining"); a basket that left the catalogue no longer makes the whole list 404; two
saves at once or a product deleted meanwhile answer 409 `CONCURRENT_CHANGE` / 422 instead of 500; index on the basket
for the farm's reads; the co-producer's window shows what the server kept after saving; `DELETE` has its own method;
comments of the access rules match the rules; unused texts removed; tests added for another farm's delivery, a delivery
with the date's own composition, a cancelled subscription in the counts, `DELETE` by another co-producer and an
unknown delivery date.

### Open decisions for the owner

1. **Q-US9-6 (deadline) not built.** The provisional answer says a co-producer changes the preferences for a delivery
   "until the producer publishes the composition of that date". Because an exclusion is per basket and not per date
   (Q-US9-1), building this needs a copy of the exclusions per published date. Today a change applies at once to
   every date, also already published ones (the producer sees the current exclusions). To decide with the client.
2. **Exclusions outlive the subscription.** They belong to the co-producer and basket (Q-US9-1, TP1 domain model), so
   they stay after a subscription is cancelled and apply again in the next period with the same basket. They count
   only for current subscribers (AC4). If the group prefers them per subscription or per period, the key changes.
3. **Who on the farm sees them.** AC5 says "the people of the farm that delivers the basket"; the code gives them to
   the farm's people with OFFER (composition screen) and with DELIVERIES (delivery screen), not to those with only
   CATALOGUE or MEMBERS, and not to the AMAP's managers.
4. **Product deleted.** Deleting a product of the catalogue removes it from the exclusions without telling the
   co-producers (US8 instead refuses to delete a product used in a composition). Alternative: refuse, as US8.
5. **Past dates.** The composition screen shows, for dates already delivered, the current exclusions, not those at the
   time of the delivery (nothing is kept per date, see 1).
6. **Recording the substitution made (FR-19, second half).** Not built: candidate for MVI1.
7. **Two migrations** (`…010513_us9_exclusions` and `…011304_us9_exclusion_indexes`): can be merged into one before the
   merge to `main`.
8. **Prisma tests.** The PostgreSQL repository was only checked by hand; the project has no automated database tests.
9. **Screens of other owners.** The changes to "As minhas subscrições" (US4, Jakub), the delivery window (US6, João) and
   the composition screen (US8) are listed above, for their owners to agree.
