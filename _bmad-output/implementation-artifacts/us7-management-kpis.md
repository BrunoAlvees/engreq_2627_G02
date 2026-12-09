# US7: Management KPIs

**Owner:** João · **Built by:** Bruno with Claude Code, 09/12 (asked by Bruno as Scrum Master to avoid waiting) ·
**Branch:** `us7-management-kpis` (from `main` of 09/12, with US5) · **Sprint:** 1 · **Due:** 12/12/2026
**Status:** review: API, domain, tests and manager screen done; not reviewed by another member yet. The values stay at
zero in production until US4 (subscriptions) and US6 (delivered quantities) exist. João (owner) not consulted yet.
**Depends on:** US2 periods and delivery dates (in `main`), US5 subscription port (in `main`), US4 co-producer
subscriptions (Jakub, not started), US6 delivered quantities (João, not started), T6 roles (in `main`).

## User story (brief, section 1.3, US7)

> Como Gestor quero poder consultar alguns KPIs críticos para a gestão, e.g., valor entregue por produtor por entrega
> e por período, valor médio subscrito por coprodutor por entrega e por período.

As a Manager I want to consult some KPIs critical for management, e.g. value delivered per producer per delivery and
per period, average value subscribed per co-producer per delivery and per period.

## Sources and decisions already taken

| Source | What it gives US7 |
|---|---|
| Brief, US7 | The two example KPIs above |
| [Sprint 1 plan](../../docs/tp2/Sprint1PlanEN.md), Q6 and section 2.1 (decided 08/12) | Only the two examples in Sprint 1: **K1** and **K2**, with their formulas; producer KPIs (K3 to K6) go to Sprint 2 or the backlog |
| Plan, Q7 (group, 05/12) | The "Manager" is the **AMAP Manager** |
| Plan, 2.1 | Price = catalogue **reference price**; subscribed value = subscribed quantity × reference price; delivered value = delivered quantity × reference price |
| [Domain model](../../docs/tp2/diagrams/domainModel/DomainModelTP2EN.md) D9, D15 | Subscribed and delivered quantity in the **SubscriptionLine** (on a DeliveryDate); a **Subscription** is for one producer's PeriodOffer |
| TP1 NFR-13, NFR-14 | Screen in Portuguese and English; money as "32,00 €" |

## Domain model used

No new class and nothing stored: the KPIs are calculated each time from the period (**SubscriptionPeriod**,
**DeliveryDate**) and its **Subscriptions** / **SubscriptionLines**. They are read through the same port as US5
(`SubscriptionSource` in `domain/accountStatement.ts`), which holds only the fields the calculations need until US4
gives the real classes. One in-memory source is shared by US5 and US7, so both see the same subscriptions.

## Acceptance criteria

Every criterion has automated tests in `app/backend/tests/managementKpis.test.ts` (describe blocks AC1 to AC5) and
`tests/access.test.ts` (AC3). The test data is the Sprint Review demo (plan, 2.2).

| # | Acceptance criterion | Test |
|---|---|---|
| AC1 | **K1:** for one period, the value delivered by each producer on each delivery date and over the period = Σ delivered quantity × reference price; producers by name. A delivery not recorded yet (US6) counts 0 and is marked "not recorded", so 0 € is not read as "nothing delivered". | `AC1` |
| AC2 | **K2:** on each delivery date and over the period, the average value subscribed per co-producer = Σ subscribed value ÷ number of distinct co-producers with a line on that date (or in the period). The **subscribed** value is used, not the delivered one. No co-producer → no average (null), not 0. | `AC2` |
| AC3 | Only a manager of the period's AMAP reads its KPIs: another AMAP's manager, a farm, a co-producer and FAIR get 403; no session gets 401. | `access.test.ts` |
| AC4 | Unknown period → 404. A period without subscriptions (e.g. a draft) answers 200 with zeros. | `AC4`, `AC2` |
| AC5 | Invalid data from US4/US6 is refused, not counted: a negative delivered quantity, a line on a date that is not a delivery date of the period, a subscribed quantity of 0 → 422 `INVALID_SUBSCRIPTION`. | `AC5` |

## Assumptions (provisional, none adds a requirement)

| # | Assumption | Why |
|---|---|---|
| A1 | Money is rounded to the cent per line (as US5), and the average to the nearest cent | US5 does the same; the brief gives no rule |
| A2 | A delivered quantity may be more than the subscribed one | US6: changes "positivas e negativas" (Q5); no limit |
| A3 | Only **open** periods are offered on the screen; the latest is chosen first | A draft has no subscriptions (US4 subscribes to an open period) |
| A4 | The KPIs are not stored or "triggered" (unlike US5): they are read | The brief says "consultar"; nothing to keep |

## REST API

| Method and path | Answer |
|---|---|
| `GET /api/subscription-periods/{id}/kpis` | 200 `{ periodId, deliveryDates, deliveredByProducer[] (K1), averageByDelivery[] and averageOverPeriod (K2) }`; 401, 403 (AC3), 404 (AC4), 422 (AC5) |

## Screen

`/kpis`, menu "Indicadores" of the AMAP management (the entry existed as "soon"). Built with the base components in
`src/ui`, texts in PT and EN. Two figures at the top (value delivered in the period, average value subscribed per
co-producer), then a table per KPI with the delivery dates as rows (a period has many dates, an AMAP few producers),
and a "Período" total row. While there are no subscriptions a notice says why the values are zero. Checked in the
browser with the local database (empty state) and with the demo data given to the page (K1 94,50 €; K2 49,00 €).

## Files changed

- `app/backend/src/domain/managementKpis.ts`, `src/routes/managementKpis.ts` (new); `src/access/policy.ts` (GET rule);
  `src/app.ts`, `src/server.ts` (one subscription source shared by US5 and US7)
- `app/backend/tests/managementKpis.test.ts` (new), `tests/access.test.ts` (AC3)
- `app/frontend/src/kpis/` (new: `Kpis.tsx`, `api.ts`, `messages.ts`, `kpis.css`); `src/App.tsx` (route `/kpis`);
  `src/ui/index.tsx` (menu entry gets its path; Bruno's file)

## Verification

189 backend tests pass (9 new for US7: 8 in managementKpis.test.ts, 1 in access.test.ts); frontend type-checks and builds.

## Next steps

- João (owner) and another member review it; then merge into `main`.
- When US4 is in `main`: an adapter gives its Subscriptions to `SubscriptionSource` (shared with US5).
- When US6 records deliveries: the delivered quantities fill K1 with no change here.
