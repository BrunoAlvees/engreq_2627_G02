# US7 (Sprint 2): the KPIs added by brief v2

**Owner:** to assign at Sprint 2 planning (US7 was João's in Sprint 1) · **Sprint:** 2 · **Due:** 03/01/2027
**Status:** review (implemented by the hpserver agent, 27/12; not reviewed yet by the owner). Drafted by Bruno with Claude Code, 26/12; the acceptance criteria are still **proposals** to confirm with the client.
**Continues:** [US7 of Sprint 1](us7-management-kpis.md) (K1 and K2, in `main`).
**Depends on:** [US8](us8-basket-composition.md) for the products inside a basket; [accounts and joining](t7-accounts-and-joining.md) for the joining date.

## What the brief adds (version 2.0 of 22/12, section 1.3, US7)

> ... peso e valor entregue por produto, tempo médio de permanência dos coprodutores, distribuição de vendas valores
> de vendas por produtor tendo em conta número de entregas.

Three new examples: weight and value delivered per product; average time co-producers stay; distribution of sales
value per producer, taking the number of deliveries into account. K1 and K2 stay.

## Sources

| Source | What it gives |
|---|---|
| Brief v2, US7 | The three KPIs above |
| TP1 defence, recommendation 2 | Break the basket into products so that "how many kg of lettuce were sold" can be calculated |
| Domain model D1, D2, D4 | Product separate from Offer; a basket line points to a Product with a quantity |
| Sprint 1 plan, 2.1 | K1 to K5 and their formulas; the new ones are numbered K6 to K8 |
| TP1 FR-07 | The system records a co-producer leaving an AMAP |

## What exists today and what is missing

| KPI | Data in `main` | Missing |
|---|---|---|
| K6 weight and value delivered per product | Delivered quantity per subscription line (US6); packaging amount and unit of a SimpleOffer; products and quantities of a basket | Only kg and g are weights: litres, units, dozens and bunches have no weight. A basket has one price, not a price per product |
| K7 average time co-producers stay | A co-producer belongs to an AMAP | No joining date and no leaving date |
| K8 sales distribution per producer | Subscribed and delivered value per producer (K1); delivery dates | The formula: the brief's sentence can be read in more than one way |

## Questions for the client, with the assumption used if there is no answer

| # | Question | Provisional assumption (group decision, to record in the report) |
|---|---|---|
| Q-US7-1 | For products not sold by weight (unit, dozen, bunch, litre), is the "weight" KPI the quantity in the product's own unit, or must each product have a weight? | Quantity in the product's own unit; kg and g added together as kg |
| Q-US7-2 | The value of a product delivered inside a basket: how is the basket's price divided among its products? | Value per product only for simple offers; baskets shown as one line with their own value, and their products counted in quantity only |
| Q-US7-3 | Does a co-producer's time start when they join the AMAP or at their first subscription? Do those who left count? | From the joining date to the leaving date, or to today for those still in; all co-producers count |
| Q-US7-4 | "Distribuição de vendas por produtor tendo em conta número de entregas": is it each producer's share of the sales, the sales per delivery, or both? | Both: sales value per producer, its share of the AMAP's total, and the value divided by that producer's number of deliveries in the period |
| Q-US7-5 | Are "sales" the subscribed value or the delivered value? | Subscribed value, as in US5 (amounts follow the subscription, Q3 and Q4 of Sprint 1) |

## Proposed acceptance criteria

| # | Criterion | Source |
|---|---|---|
| AC-K6a | For a period, the manager sees per Product the quantity delivered (kg for weighed products, the product's unit otherwise), adding simple offers and basket contents | Brief v2; D4 |
| AC-K6b | For a period, the manager sees per Product the value delivered through simple offers | Brief v2; Q-US7-2 |
| AC-K7 | The manager sees the average time the AMAP's co-producers have stayed, and how many were counted | Brief v2 |
| AC-K8 | For a period, the manager sees per producer the sales value, its share of the total and the value per delivery | Brief v2; Q-US7-4 |
| AC-K9 | Only a manager of the AMAP reads these KPIs (as K1 and K2) | TP1 NFR-04 |

## Impact to agree with the group

- **Domain model:** joining and leaving dates of a co-producer (Bruno).
- **Report:** activity diagram 6.7 and section 7.7.

## Implementation (hpserver agent, Claude Code, 27/12)

Not reviewed yet by the owner. Branch `us7-kpis-sprint2`, started from `origin/us8-basket-composition` with
`origin/t7-accounts-and-joining` merged in (Sprint 2 plan, section 4: US7 needs US8 for the products inside a basket and
T7 for the joining date). The merge had four conflicts (`server.ts`, `App.tsx`, `ui/index.tsx`, the AI-use log), solved
by keeping both sides; `/compositions` (US8) was added to T7's `session/screens.ts`, and the US8 tests now link the farms
with T7's `activeSupply` (the old `setSupply` no longer exists). Every point marked **provisional** follows the
assumption of the question table above, because the client has not answered yet.

### Provisional assumptions used

| Question | What the code does |
|---|---|
| Q-US7-1 weight | Grams are added as kilos (a product counted in g is shown in kg). Every other unit stays as it is (unit, dozen, bunch, litre, millilitre). Baskets are broken into products with US8's calculation (the composition of each date), which already adds a 500 g box to a product counted in kg |
| Q-US7-2 basket value | The value per product is only that of simple offers (delivered quantity × catalogue reference price). Each basket is one line of its own (baskets delivered × reference price); its products count in quantity only. The screen shows "—" for a product delivered only inside baskets |
| Q-US7-3 stay | From `joinedOn` to `leftOn`, or to today (Lisbon) for those still in; every CoProducer of the AMAP counts, current and past. Average in days (one decimal); the screen also shows months (365.25 ÷ 12 days) |
| Q-US7-4 distribution | Both readings: sales per producer, share of the AMAP's total (one decimal), and sales ÷ the producer's number of deliveries |
| Q-US7-5 sales | Subscribed value (quantity subscribed × reference price), as US5 and K2 |

### What each criterion does now

| AC | Where | Tests (`app/backend/tests/managementKpisSprint2.test.ts`) |
|---|---|---|
| AC-K6a | `GET /api/subscription-periods/:id/kpis/products` → `products`: per producer and Product, the quantity of the recorded deliveries (US6) in the period, simple offers and basket contents together. 404 for an unknown period | "AC-K6a" (3) |
| AC-K6b | Same resource: `simpleOffersValue` on each product, and `baskets` (one line per basket: baskets delivered and their value; a basket recorded as 0 does not count) | "AC-K6b" (1) |
| AC-K7 | `GET /api/amaps/:amapId/kpis/co-producer-stay` → `{ coProducers, current, left, averageDays }` (`averageDays: null` without co-producers). It belongs to the AMAP, not to a period: the card shows as soon as the AMAP is chosen | "AC-K7" (3) |
| AC-K8 | Added to the Sprint 1 resource `GET /api/subscription-periods/:id/kpis` (same subscriptions as K1 and K2): `salesByProducer` (`sales`, `sharePercent`, `deliveries`, `salesPerDelivery`) and `salesTotal` | "AC-K8" (1) |
| AC-K9 | `src/access/policy.ts`: the two new resources need a manager of that AMAP (K8 is in the resource that already had the rule). Another AMAP's manager, a farm and a co-producer get 403, no session 401 | "AC-K9" (1) |

Screen: the "Indicadores" page (`/kpis`) has three new cards under K1 and K2, built with the base components and in PT and
EN: "Tempo médio de permanência dos coprodutores" (K7), "Distribuição das vendas por produtor" (K8) and "Quantidade e
valor entregue por produto" (K6). Frontend tests: `src/kpis/format.test.ts` (2: the stay in days and months, the share as
each language writes percentages).

Backend: 358 tests pass (US7 Sprint 2: 9). Frontend: 19 tests pass (US7 Sprint 2: 2). Backend and frontend build. K7 was
checked by hand against PostgreSQL (development database): `listCoProducers` of the Prisma repository gives the joining
date as a `CalendarDate`. K6 and K8 read only repositories that US4, US6 and US8 already use in PostgreSQL. No migration.

### Files changed

- Backend: `src/domain/managementKpisSprint2.ts` (new: K6 `ProductKpiService`, K7 `CoProducerStayService`);
  `src/domain/managementKpis.ts` (K8 in `calculateKpis` and its JSON); `src/routes/managementKpis.ts` (two
  sub-resources); `src/access/policy.ts` (two rules); `src/app.ts`, `src/server.ts` (wiring);
  `tests/managementKpisSprint2.test.ts` (new, 9 tests).
- Frontend: `src/kpis/Kpis.tsx` (three cards, K6 and K7 loaded apart so that a failure there does not hide K1, K2 and
  K8), `src/kpis/api.ts`, `src/kpis/messages.ts` (PT and EN), `src/kpis/format.ts` and `format.test.ts` (new).
- Code of other stories touched: only the merge described above (US8 `tests/basketComposition.test.ts` uses
  `activeSupply`; `session/screens.ts` of T7 knows `/compositions`). K1 and K2 (João, Sprint 1) are unchanged; their
  response only gains the two K8 fields.

### Code review (`bmad-code-review`, 4 reviewers: Blind Hunter, Edge Case Hunter, Verification Gap, Acceptance Auditor)

Fixed: K6 and K1/K2/K8 load separately on the screen; a 404 of K7 says the AMAP is missing (not "the period");
millilitres are no longer turned into litres (Q-US7-1 speaks only of grams); a delivered simple-offer value can no
longer be dropped when its quantity row is missing; the K8 total row no longer shows a fixed "100 %"; "—" instead of
0,00 € for a product only delivered inside baskets; percentages as each language writes them; the frontend reuses the
`Quantity`/`Unit` type of the catalogue; tests added for a basket delivered short (recorded 0), 401 on `/kpis` and 404 of
K7 for an unknown AMAP.

### Open decisions for the owner

1. **K8 "number of deliveries"**: the code counts the delivery dates on which the producer has subscribed lines, also
   those not delivered yet (consistent with "sales = subscribed value", Q-US7-5). The other reading is only dates
   already recorded (US6). To ask the client with Q-US7-4.
2. **K7 and a co-producer who leaves and joins again**: T7 keeps one CoProducer per person and AMAP and, on joining
   again, starts `joinedOn` anew (the earlier time is lost). K7 therefore counts only the latest stay. Keeping each stay
   needs a change in T7 and in the domain model.
3. **Domain model (Bruno)**: `joinedOn` and `leftOn` of CoProducer are in the code (T7) but not yet in
   `docs/tp2/diagrams/domainModel/` (the story's "Impact to agree with the group").
4. **K8 rounding**: each share is rounded to one decimal, so the rows may add up to 99.9 % or 100.1 %.
5. **File name**: K6 and K7 are in `managementKpisSprint2.ts` (K8 sits with K1/K2 because it reads the same
   subscriptions). The owner may prefer names per concept (`productKpis.ts`, `coProducerStay.ts`).
6. **Performance**: K6 reads the catalogue line by line (as US8's calculation does); fine for an AMAP, to revisit if
   periods grow large.
7. **No component test** of the KPI screen (the project has none for screens); only the formatting functions are tested.
8. **Report**: activity diagram 6.7 and section 7.7 still to update (the story's "Impact to agree with the group").

### Not done

- Nothing of the acceptance criteria is missing. The K6 value per product inside a basket (dividing a basket's price)
  is not calculated, by Q-US7-2.
