# 7.8 US8 – Basket composition (report section draft)

**Owner:** Leonor · **Status:** draft, to be reviewed.
Built with the story mapping steps of classes TP6/TP7 (frame → big picture → explore → slice) and MoSCoW.
Details and sources: [US8 story file](../../../_bmad-output/implementation-artifacts/us8-basket-composition.md);
activity diagram in section 6.8.

## User Story

| | |
|---|---|
| **User story** | As a Producer I want to define the composition of a basket. |
| **Owner** | Leonor |
| **Description** | Co-producers subscribe to a generic basket, but its composition may change on each delivery. For each delivery date the producer defines the products and quantities of the basket and publishes them; the subscribed co-producers are told. The same data supports production planning and the product KPIs (US7). |

## Story Map – proposal

### Frame

| | |
|---|---|
| **What** | Defining, publishing and consulting what each basket holds on each delivery date |
| **Who** | **Producer** (farm people with OFFER) · co-producers read what was published · AMAP managers see the product KPIs |
| **Why** | The content changes with the season and the harvest (Sprint 1 plan, professor, 02/12); TP1 FR-25 asks that each co-producer sees what they will collect |

### Backbone and slices

| | 1. Define *(Producer)* | 2. Publish *(Producer / System)* | 3. Consult *(Co-producer)* | 4. Plan and measure *(Producer, AMAP Manager)* |
|---|---|---|---|---|
| **MVP** | Composition per date, catalogue composition by default, restore it | Publication with an email to the subscribers | Published composition of each delivery | Subscribed and delivered quantities per product, totals over periods; product KPIs (US7) |
| **Next** | Preferences and substitutes per co-producer (US9, separate story) | Every email kept in the notifications (T8) | — | — |
| **Backlog** | — | Reminder before each delivery (TP1 FR-35); email in the person's language | — | — |

## Prioritisation Rationale – proposal (MoSCoW)

- **Must:** definition per date, publication, email and the co-producer's view: they are the story of the brief.
- **Should:** planning with subscribed and delivered quantities: the brief names it as a reason for the composition.
- **Could:** restore the catalogue composition, number of baskets in the email, totals over several periods.
- **Won't (this sprint):** a cut-off some days before the delivery, and a filter of "active" products (the domain model
  has no such attribute).

## Acceptance Criteria

Each criterion has automated tests (`app/backend/tests/basketComposition.test.ts`; AC12 in the frontend,
`basketCompositions/totals.test.ts`). The criteria are proposals: the client has not confirmed them.

1. **AC1** The producer defines the composition of a basket for a delivery date, with products of its own catalogue and quantities.
2. **AC2** A date without its own composition uses the basket's composition from the catalogue.
3. **AC3** On publication, each co-producer subscribed to that basket on that date is notified with the list of products.
4. **AC4** The co-producer sees the published composition of each basket delivery in their subscriptions.
5. **AC5** The producer sees, per product, the quantities delivered on past dates.
6. **AC6** Only the farm's people with OFFER define compositions, with that farm's products only.
7. **AC7** The composition of a date already delivered cannot be changed.
8. **AC8** The co-producer never sees a draft: before publication the screen says so; after a change, the last published list stays until the next publication.
9. **AC9** The producer can put a date back to the catalogue composition, after confirming.
10. **AC10** The producer sees per product what is subscribed on each date still to deliver.
11. **AC11** The publication email says how many baskets the co-producer has on that date.
12. **AC12** The producer can add up the delivered quantities of several periods, per product.

## Assumptions and decisions (Leonor, 29/12; provisional until the client answers)

| # | Assumption |
|---|---|
| A1 | The catalogue composition is the usual one, used when the producer defines nothing for the date |
| A2 | The email is sent when the producer publishes, with no fixed number of days before the delivery |
| A3 | The composition can change until the delivery |
| A4 | The composition never changes the price of the basket (risk sharing) |

## Screenshots

To be taken on the published application:

1. *Figure 7.8.1: the producer's compositions of the baskets, per delivery date.*
2. *Figure 7.8.2: changing the composition of one date.*
3. *Figure 7.8.3: the co-producer's subscription with the published composition.*
4. *Figure 7.8.4: quantities subscribed and delivered per product.*
5. *Figure 7.8.5: the composition screen on a phone.*
