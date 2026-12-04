# US3: Producer offer in a subscription period

**Owner:** Leonor · **Sprint:** 1 · **Due:** 09/12/2026
**Status:** BLOCKED, not implemented. Draft criteria only, for the group to confirm.

## User story (brief, section 1.3, item 3)

> As a Producer I want to create the offer of products in the subscription period defined by the AMAP management. For that I must be able to choose the dates on which I want to deliver products, choose from my catalogue which products I want to deliver and on which dates, and define the forms of payment and their splitting (e.g. full or in instalments).

## Why it is blocked

| Blocker | Who | What is missing |
|---|---|---|
| **US2** (subscription period) | Liane, due 07/12 | The offer lives *inside* a `SubscriptionPeriod` and chooses among its `DeliveryDates`. Neither exists in the code yet. Building them here would duplicate US2 (one owner per story). |
| **Client question Q2** | Group, with the client | Which payment methods and instalment options exist (e.g. full, monthly, per delivery)? Nothing in TP1 fixes them. AGENTS.md rule 1: the AI does not invent them; the group asks the client. |
| **US1** | Leonor | Done (see [us1-product-catalogue.md](us1-product-catalogue.md)): the catalogue exists. |
| Client question **Q1** | Group | Is a basket's content fixed in the catalogue or does it change on each delivery date? It decides how the offer references baskets. |

## Domain model used (when unblocked)

`PeriodOffer` = what one producer offers in one period, with `PeriodOfferLines` (offer × delivery dates) and `PaymentOptions` ([domain model](../../docs/tp2/diagrams/domainModel/DomainModelTP2EN.md), D7 and D8).

## Draft acceptance criteria (to confirm; derived only from the brief)

| # | Criterion |
|---|---|
| AC1 | A producer creates an offer for a subscription period that exists, choosing delivery dates **that belong to that period**. |
| AC2 | The producer picks, from **its own catalogue** (simple offers and baskets), which items it delivers and on which of the chosen dates. |
| AC3 | The producer defines the payment forms and their splitting (**to be defined with Q2**). |
| AC4 | A producer has at most one offer per period (to confirm). |
| AC5 | A producer cannot use another producer's catalogue items nor a period that does not exist (404 / 422). |
| AC6 | The offer can only be created while the period is open for offers (**rule to confirm**). |

## Questions to take to the group and the client

1. Q2 (payment methods and instalments), Q1 (basket content), and: may a producer change an offer after co-producers subscribe (affects US4)?
2. When is an offer "closed" for subscriptions? (the brief does not say)

## Next steps once US2 and Q2 are done

1. Add `PeriodOffer`, `PeriodOfferLine` and `PaymentOption` to `schema.prisma` and the domain.
2. Implement `POST/GET /api/producers/:id/period-offers` with the criteria above, with tests.
3. Offer screen in React; screenshots for report section 7.3; activity diagram 6.2 (Offer Creation).
