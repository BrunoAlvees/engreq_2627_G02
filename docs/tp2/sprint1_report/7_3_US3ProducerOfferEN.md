# 7.3 US3 – Producer Offer (report section draft)

**Owner:** Leonor · **Status:** draft for the owner and the group to review. The story map and the prioritisation rationale are **proposals**: the group decides them (plan, decisions D3 and D4).
Details, assumptions and what was not verified: [US3 story file](../../../_bmad-output/implementation-artifacts/us3-producer-offer.md).

## User Story

| | |
|---|---|
| **User story** | As a Producer I want to create the offer of products in the subscription period defined by the AMAP management. For that I must be able to choose the dates on which I want to deliver products, choose from my catalogue which products I want to deliver and on which dates, and define the forms of payment and their splitting (e.g. full or in instalments). |
| **Owner** | Leonor |
| **Description** | Once the AMAP Manager opens a subscription period (US2) and the producers are notified, each producer creates a **PeriodOffer**: which items of its catalogue (US1; simple offers and baskets) it delivers on which of the period's delivery dates, and its **payment options** (method and number of instalments; 1 = paid in full). The offer is the basis of the co-producer's subscription (US4). |

## Story Map (MVP / MVI1 / MVI2 / Backlog) – proposal

| Level | Items |
|---|---|
| **MVP** | Create the offer for an **open** period · choose catalogue items (simple offers and baskets) and, for each, the delivery dates of that period · define payment options (method, instalments) · one offer per producer and period · list and read the producer's offers · validation (own catalogue, dates of the period, no repeats) |
| **MVI1** | Change the offer while the period is open (API and screen done) |
| **MVI2** | Composition of a basket **per delivery date** (domain model D4; to decide with Bruno whether it belongs here, to US6 or to the backlog) |
| **Backlog** | Capacity or quantities per date · withdraw or delete an offer · rules for changing an offer after co-producers subscribe (needs US4) · closing date for offers |

## Prioritisation Rationale – proposal

- **MVP.** Without the offer there is nothing for the co-producer to subscribe to: US4, US5 and US6 all start from it. The brief names the three parts (dates, products, payment forms) as the story itself, so all three are in the MVP. It depends on US1 (catalogue) and US2 (period and dates), which are already in `main`. Effort: medium (one new aggregate with lines and options, one screen with a table of items × dates).
- **MVI1.** Changing the offer is needed soon (a producer will correct a date or a payment option), but the first offers can be created without it and it adds little risk: the same validation is reused. It was built together with the MVP because it reuses it.
- **MVI2.** The basket's content changing on each delivery is a real need (client question Q1), but the brief's US3 does not ask for it and it depends on a decision about which story owns it.
- **Not justified (Backlog).** Items without an immediate need or that depend on stories not built yet.

## Acceptance Criteria

Each criterion has at least one automated test (`app/backend/tests/periodOffer.test.ts`, 33 tests; 102 in the whole project).

1. **AC1** A producer creates its offer for an existing subscription period, choosing delivery dates of that period.
2. **AC2** The producer picks, from its own catalogue, simple offers and baskets and, for each, the delivery dates.
3. **AC3** The producer defines at least one payment option, each with a method and a number of instalments (a whole number, 1 = in full).
4. **AC4** A producer has one offer per period.
5. **AC5** Nothing foreign or repeated: only the producer's own catalogue items and the period's own dates, without repeats.
6. **AC6** The period must be open.
7. **AC7** While the period is open the producer changes its lines and payment options (not the period).
8. **AC8** A producer lists and reads only its own offers.
9. **AC9** REST: 201 and `Location` on creation, 404 / 409 / 422 as described, 400 malformed JSON.

## Screenshots

![US3: the producer's offer for the period January to June 2027, with the items ticked on the delivery dates and two payment options](img/us3_period_offer_screen.png)

*Figure 7.3.1: "Period offer" screen. The producer ticks, for each catalogue item, the delivery dates of the period (a basket on all four dates, potato on two, onion on the other two) and defines two payment options (MB Way in full; bank transfer in 6 instalments). Sample data; the interface is in Portuguese (the pilot AMAP is in Porto) and has an EN switch.*
