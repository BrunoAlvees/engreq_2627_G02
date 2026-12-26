# US9: products a co-producer prefers not to receive, and their substitutes

**Owner:** to assign at Sprint 2 planning · **Sprint:** 2 · **Due:** 03/01/2027
**Status:** draft (Bruno with Claude Code, 26/12). Acceptance criteria are **proposals**; no code yet.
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

## What exists today

Nothing: no class, route or screen.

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
