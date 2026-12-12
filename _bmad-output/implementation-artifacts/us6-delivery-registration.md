# Story 1.6: US6 – Delivery Registration

Status: done

**Owner:** João Mata· **Branch:** `us6-delivery-registration` · **Sprint:** 1 · **Due:** 11/12/2026
**Depends on:** US2 periods and delivery dates, US3 offers, US4 subscriptions, T6 roles (all in `main`). Feeds US7 (K1).

## User story (brief, section 1.3, US6)

> Como Produtor quero registar as entregas de produtos, podendo alterar as quantidades face ao subscrito
> (alterações positivas e negativas).

As a Producer I want to record the deliveries of products, being able to change the quantities against what was
subscribed (positive and negative changes).

## Sources and decisions already taken

| Source                                                                     | What it gives US6                                                                                                                         |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Brief, US6                                                                 | Record deliveries; changes up and down                                                                                                    |
| [Sprint 1 plan](../../docs/tp2/Sprint1PlanEN.md), Q5 (05/12)               | No limit to the change; the brief does not say who must be informed                                                                       |
| Plan, Q3 (08/12) and US5 AC5                                               | Delivered quantities never change the amounts to pay or to receive (risk sharing; the producer compensates in kind later, FR-26, backlog) |
| Plan, 2.1 (08/12)                                                          | Delivered value = delivered quantity × reference price, used by K1 (US7)                                                                  |
| Plan, 2.2, demo step 9                                                     | Sofia (BioGoods) records 12/01: eggs 0 instead of 1 for Luisa; baskets as subscribed                                                      |
| [Domain model](../../docs/tp2/diagrams/domainModel/DomainModelTP2EN.md) D9 | Subscribed and delivered quantity in the **SubscriptionLine**                                                                             |
| Domain model D6, task T6                                                   | Only the farm's people whose FarmRoles give **DELIVERIES**                                                                                |
| TP1 mockups D06 and M10                                                    | Look of the list of deliveries and of the recording window                                                                                |

## Decisions on the open points of report 6.5

| #   | Question                               | Decision                                                                                            | Why                                                                                                                                                                                      |
| --- | -------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| O1  | Record before the date? Correct after? | **Yes to both**, while the period is open                                                           | The demo (13/12/2026) records the delivery of 12/01/2027; the producer may prepare the list the day before; mistakes happen. PUT replaces the delivery, so correcting is the same action |
| O2  | Default delivered quantity             | The screen **starts with the subscribed quantity**; the API stores nothing until the producer saves | Usually most lines are as subscribed (demo step 9: one change in three lines); K1 keeps showing "por registar" until the delivery is saved                                               |
| O3  | Tell the co-producer about a change?   | **No, not in Sprint 1** → backlog                                                                   | Not in the brief's US6; the client did not say who must be informed (Q5). Mockup M10's "Guardar e avisar coprodutores" stays out                                                         |
| O4  | Per date or per co-producer?           | **Per delivery date, all co-producers at once**, and the whole delivery is sent                     | Matches the demo and mockups D06/M10; sending every line means one producer's delivery on one date is never half recorded in K1                                                          |

No new class and no database change: `SubscriptionLine.deliveredQuantity` already existed (US4 migration, null until US6).

## Acceptance criteria

Tests in `app/backend/tests/delivery.test.ts` (15 tests, one `describe` per criterion), with the demo data.

| #   | Acceptance criterion                                                                                                                                                                                                                                                                                                                                                                    | Test  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| AC1 | The producer sees its deliveries in a period: one per delivery date with subscriptions to its farm (co-producers, subscribed, delivered, lines changed, recorded or not), and for one delivery each co-producer's line (item, packaging, subscribed quantity, delivered quantity or none). Another farm's subscriptions are not shown; a date without subscriptions to the farm is 404. | `AC1` |
| AC2 | The producer records the delivery: one delivered quantity per line of that date (200); the delivery is marked recorded and the other dates are not touched. It can be corrected by recording it again. A delivery with lines missing is refused (422 `INCOMPLETE_DELIVERY`) and nothing is saved.                                                                                       | `AC2` |
| AC3 | Quantities may be more or less than subscribed, with no limit; 0 means not delivered. Only whole numbers from 0 (422 `INVALID_QUANTITY`); a line that is not in the delivery (422 `NOT_IN_DELIVERY`), a repeated line (422 `DUPLICATE_LINE`), no list of lines (422 `INVALID_FIELD`).                                                                                                   | `AC3` |
| AC4 | Delivered quantities do not change the amounts to pay (US5); K1 (US7) shows the delivered value and "recorded" for that date; K2 keeps the subscribed value.                                                                                                                                                                                                                            | `AC4` |
| AC5 | Only the farm's people with DELIVERIES read and record its deliveries: another farm, a person of the farm without DELIVERIES, the AMAP manager and a co-producer get 403; no session 401. Unknown period or delivery date 404; a period that is not open 409 `PERIOD_NOT_OPEN`.                                                                                                         | `AC5` |

## REST API

| Method and path                                                                               | Answer                                                                                                                                    |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/producers/{producerId}/subscription-periods/{periodId}/deliveries`                  | 200 `{ periodId, status, deliveries[] }`, one per delivery date with subscriptions (AC1)                                                  |
| `GET /api/producers/{producerId}/subscription-periods/{periodId}/deliveries/{deliveryDateId}` | 200 `{ periodId, producerId, deliveryDate, recorded, lines[] }` (AC1); 404                                                                |
| `PUT /api/producers/{producerId}/subscription-periods/{periodId}/deliveries/{deliveryDateId}` | Body `{ lines: [{ subscriptionId, offerKind, offerId, deliveredQuantity }] }` → 200 with the delivery (AC2, AC3); 401, 403, 404, 409, 422 |

PUT because recording replaces the whole delivery and repeating it gives the same result (idempotent).

## Screen

`/deliveries`, menu "Entregas" of the producer area (the entry existed as "em breve"). Look of mockups D06 (table of
deliveries with "Registar entrega") and M10 (one delivery). Built only with `src/ui` components; texts in PT and EN.
One farm, AMAP or open period is taken directly; the latest open period is chosen first. The window lists every
co-producer's line with − / quantity / +, marks "faltou" (0) or the difference, reminds that the amounts do not
change, and records the whole delivery. Checked in Chromium with the demo data (desktop PT and EN, phone 390 px):
screenshots in `docs/tp2/sprint1_report/img/us6_*.png`. Not from the mockups (backlog): published basket contents,
absences, swaps, compensation text, exclusions, notifying co-producers.

## Assumptions and known limits

| # | Assumption / limit | Status |
|---|---|---|
| A1 | Delivered quantities are whole units of the offer, like the subscribed ones (boxes, baskets, dozens). Weighed products (price per kg settled at delivery) are domain model open question 2 | Provisional |
| A2 | A farm that stopped supplying the AMAP (P6) still records the deliveries already subscribed | Provisional |
| A3 | US4 lets a co-producer change a subscription until its first delivery; a change replaces its lines, so a delivery recorded **before** its date for that co-producer would be cleared. Rare (recording early is for the demo and preparation); the screen then shows the delivery as not recorded | Known limit, to discuss with Jakub (US4) |
| A4 | Recording writes each changed subscription separately (no transaction across subscriptions) | Technical; enough for Sprint 1 |

## Files changed

- New: `app/backend/src/domain/delivery.ts`, `src/routes/deliveries.ts`, `tests/delivery.test.ts`
- Changed: `app/backend/src/access/policy.ts` (3 rules, DELIVERIES), `src/app.ts`, `src/server.ts` (wiring)
- New: `app/frontend/src/deliveries/` (`Deliveries.tsx`, `api.ts`, `messages.ts`, `deliveries.css`)
- Changed: `app/frontend/src/App.tsx` (route `/deliveries`), `src/ui/index.tsx` (menu entry gets its path; Bruno's
  file, one line, as US7 did)
- Docs: this file; `sprint-status.yaml`; plan 3.2 status; report 6.5 (decisions O1–O4) and new 7.6; AI-use log

## Verification

- Backend: **250 tests pass** (235 before + 15 new). `tsc` shows no error in the changed files (the Prisma
  repositories need `prisma generate`, as before).
- Frontend: `tsc -b`, `vite build` and `oxlint` pass with no warnings.
- Browser: whole demo step 9 done on the screen; the US7 screen then shows K1 = 33,00 € for BioGoods on 12/01.

## Code review (12/12, Bruno with Claude Code)

Backend, tests and access rules checked against AC1–AC5; the delivered quantity is saved by the PostgreSQL repository
too. Fixes applied in `main`:

- R1: the screen listed only the AMAPs the farm still supplies, so assumption A2 (a farm that stopped supplying still
  records the deliveries already subscribed) could not be done on the screen. It now lists every AMAP the farm supplied.
- R2: changing the farm or the AMAP kept the previous AMAPs or periods in the lists until the new ones came.
- R3: an error message stayed on screen after the next action succeeded; opening or saving a delivery now clears it.
- R4: in the delivery window the first cell of each row was `display: flex`, so its row lines did not meet the others.

Checked in the browser (local, PostgreSQL) on 12/12: demo step 9 recorded and corrected, K1 = 33,00 € for BioGoods on
12/01, amounts (US5) unchanged, and every role's screens open (admin, manager, farm, co-producer).

Left as they are (to discuss): A3 and A4 above; the totals "subscritos / entregues" add units of different offers
(baskets and dozens), as mockup D06 does, so they count items, not a quantity of one product.

## Next steps

- Another member reviews (`bmad-code-review`), then merge into `main`.
- Backlog: tell the co-producers about changes (O3); compensation of missing items (FR-26); K4 fulfilment rate
  (Sprint 2) can use the same quantities.
