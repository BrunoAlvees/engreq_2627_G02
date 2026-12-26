# US7 (Sprint 2): the KPIs added by brief v2

**Owner:** to assign at Sprint 2 planning (US7 was João's in Sprint 1) · **Sprint:** 2 · **Due:** 03/01/2027
**Status:** draft (Bruno with Claude Code, 26/12). Acceptance criteria are **proposals**; no code yet.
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
