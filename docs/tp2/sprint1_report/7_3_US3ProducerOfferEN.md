# 7.3 US3 – Producer Offer (report section draft)

**Owner:** Leonor · **Status:** draft for the owner and the group to review. Updated 09/12 after the code review (Bruno), the payment schedules (D14) and the screen redesign. The story map and the prioritisation rationale are **proposals**: the group decides them (plan, decisions D3 and D4).
Details, assumptions and what was not verified: [US3 story file](../../../_bmad-output/implementation-artifacts/us3-producer-offer.md) and its [code review](../../../_bmad-output/implementation-artifacts/us3-producer-offer-review.md).

## User Story

| | |
|---|---|
| **User story** | As a Producer I want to create the offer of products in the subscription period defined by the AMAP management. For that I must be able to choose the dates on which I want to deliver products, choose from my catalogue which products I want to deliver and on which dates, and define the forms of payment and their splitting (e.g. full or in instalments). |
| **Owner** | Leonor |
| **Description** | Once the AMAP Manager opens a subscription period (US2) and the producers are notified, each producer creates a **PeriodOffer**: which items of its catalogue (US1; simple offers and baskets) it delivers on which of the period's delivery dates, and its **payment options**, which say **when** the co-producer pays: in full before the first delivery, monthly in a number of instalments, or at each delivery (domain model D14; the means of payment belongs to the platform). The offer is the basis of the co-producer's subscription (US4). |

## Story Map (MVP / MVI1 / MVI2 / Backlog) – proposal

| Level | Items |
|---|---|
| **MVP** | Create the offer for an **open** period · choose catalogue items (simple offers and baskets) and, for each, the delivery dates of that period · define the payment options (when the co-producer pays) · one offer per producer and period · list and read the producer's offers · validation (own catalogue, dates of the period, no repeats) · only farms that supply the period's AMAP (P6) |
| **MVI1** | Change the offer while the period is open (API and screen done) |
| **MVI2** | Composition of a basket **per delivery date** (domain model D4). Review decision D2: Bruno recommends leaving it to the Sprint 2 backlog |
| **Backlog** | Capacity or quantities per date · withdraw or delete an offer · rules for changing an offer after co-producers subscribe (needs US4; review decision D3) · closing date for offers |

## Prioritisation Rationale – proposal

- **MVP.** Without the offer there is nothing for the co-producer to subscribe to: US4, US5 and US6 all start from it. The brief names the three parts (dates, products, payment forms) as the story itself, so all three are in the MVP. It depends on US1 (catalogue) and US2 (period and dates), which are in `main`. Effort: medium (one new aggregate with lines and options, and a screen with one row per catalogue item and its dates).
- **MVI1.** Changing the offer is needed soon (a producer will correct a date or a payment option), but the first offers can be created without it and it adds little risk: the same validation is reused. It was built with the MVP because it reuses it.
- **MVI2.** The basket's content changing on each delivery is a real need (client question Q1), but the brief's US3 does not ask for it, and adding it now would mean inventing the screen and the rules before asking the client.
- **Not justified (Backlog).** Items without an immediate need or that depend on stories not built yet.

## Acceptance Criteria

Each criterion has at least one automated test (`app/backend/tests/periodOffer.test.ts`, 26 tests; 156 in the whole backend on 09/12).

1. **AC1** A producer creates its offer for an existing subscription period, choosing delivery dates of that period.
2. **AC2** The producer picks, from its own catalogue, simple offers and baskets and, for each, the delivery dates.
3. **AC3** The producer defines at least one payment option; each says when the co-producer pays: in full before the first delivery, monthly in two or more instalments, or at each delivery.
4. **AC4** A producer has one offer per period.
5. **AC5** Nothing foreign or repeated: only the producer's own catalogue items and the period's own dates, without repeats.
6. **AC6** The period must be open.
7. **AC7** While the period is open the producer changes its lines and payment options (not the period).
8. **AC8** A producer lists and reads only its own offers.
9. **AC9** REST: 201 and `Location` on creation, 404 / 409 / 422 as described, 400 malformed JSON.

Access (task T6, rules in `access/policy.ts`): a signed-in person of the farm with the OFFER permission (401 / 403 otherwise), and a farm that actively supplies the period's AMAP (403 `NOT_AN_AMAP_SUPPLIER`, P6).

## Open decisions after the code review (09/12)

| # | Decision | Reviewer's recommendation |
|---|---|---|
| D1 | An offer needs an open period, and a period can be opened only once producers can be notified (US2 step 5b) | Keep the rule; show US3 on the in-memory server until 5b is on the deployed app |
| D2 | Basket composition per delivery date (A4) | Sprint 2 backlog, linked to US1 and US6 |
| D3 | Changing an offer replaces its lines and options with new ids; rule needed once co-producers subscribe (US4) | Decide the rule with US4, then change the code |

## Screenshots

![US3: the producer's offer for the period January to June 2027: one row per catalogue item with its delivery dates, and three payment options](img/us3_period_offer_screen.png)

*Figure 7.3.1: "Period offer" screen. The producer switches on, for each catalogue item (baskets first), the delivery dates of the period (here the basket on all four dates, potato on two, onion on the other two, pumpkin not offered) and ticks how the co-producer can pay (in full before the first delivery and monthly in 6 instalments). A bar at the bottom sums up the offer and saves it. Sample data; the interface is in Portuguese (the pilot AMAP is in Porto) and has an EN switch.*
