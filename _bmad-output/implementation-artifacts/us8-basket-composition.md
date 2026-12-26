# US8: basket composition on each delivery

**Owner:** to assign at Sprint 2 planning · **Sprint:** 2 · **Due:** 03/01/2027
**Status:** draft (Bruno with Claude Code, 26/12). Acceptance criteria are **proposals**; no code yet.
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
| AC4 | The co-producer sees the composition of each basket delivery in their subscriptions | FR-25 |
| AC5 | The producer sees, per product, the quantities delivered in past delivery dates | Brief v2; FR-23 |
| AC6 | Only the farm's people with the offer permission define a composition; a composition uses only that farm's products | TP1 NFR-04; D5 |
| AC7 | A composition of a date already delivered cannot be changed | US6 |

## Impact to agree with the group

- **Domain model:** `BasketComposition` (basket, delivery date) as in D4; today's `BasketLine` becomes the default
  composition. Bruno owns the model; Leonor owns the catalogue code.
- **US6:** the delivered quantity is per basket; what was delivered per product follows from the composition of the date.
- **US2:** reuse the email sender; each notification should be stored (backlog B-03).
- **Report:** a new activity diagram (6.8) and section 7.8.
