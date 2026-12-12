# 7.6 US6 – Delivery Registration (report section draft)

**Owner:** João · **Status:** draft written by João on 11/12; checked by João on 11/12; to be reviewed.
Built with the story mapping steps of classes TP6/TP7 (frame → big picture → explore → slice) and MoSCoW (D4).
Details and sources: [US6 story file](../../../_bmad-output/implementation-artifacts/us6-delivery-registration.md);
activity diagram in section 6.5.

## User Story

| | |
|---|---|
| **User story** | As a Producer I want to record the deliveries of products, being able to change the quantities against what was subscribed (positive and negative changes). |
| **Owner** | João |
| **Description** | For each delivery date of an open period, the Producer (a farm person with the DELIVERIES permission) sees what every co-producer subscribed from the farm and records what was actually delivered: the same, less (0 if missing) or more. The delivered quantity is kept next to the subscribed one in each SubscriptionLine (domain model D9). It does not change the amounts to pay or receive (risk sharing, plan Q3); it feeds KPI K1, value delivered per producer (US7). |

## Story Map – proposal

### Frame (TP7, step 1)

| | |
|---|---|
| **What** | Recording, per delivery date, what each co-producer actually received from the farm |
| **Who** | **Producer** (farm people with DELIVERIES record) · the AMAP Manager reads the result in the KPIs (US7) · co-producers are affected but do not act here |
| **Why** | Production varies (weather, pests): today missing items are arranged by WhatsApp message and nothing is recorded (TP1 SRS, section 2.1, "what FAIR-AMAP replaces"). Without them the AMAP cannot know the value really delivered (K1) |

### Backbone, tasks and slices (TP7, steps 2 to 4)

| | 1. Choose the delivery *(Producer)* | 2. Record the quantities *(Producer / System)* | 3. Follow up *(Producer, AMAP Manager)* | 4. Tell and compensate *(Producer, Co-producer)* |
|---|---|---|---|---|
| **MVP** | Farm, AMAP and open period (taken directly when there is one); list of the period's deliveries with status | Every co-producer's line, starting at the subscribed quantity; change up or down, 0 = missing; whole delivery saved at once; correct later | Delivered next to subscribed, lines changed, "Registada"; K1 in US7 | — |
| **MVI1** | — | Basket composition per date (domain model D4) shown with the delivery | K4 fulfilment rate per product (Sprint 2) | Tell the co-producers what changed (O3; FR-35) |
| **MVI2** | Field workers' harvest list (K3, defence recommendation 6) | Absences and who collects (FR-27) | Collection confirmation (FR-28) | Compensation of missing items in a later delivery (FR-26) |
| **Backlog** | — | Weighed products settled at delivery (domain model open question 2) | Export of deliveries (FR-42) | Exclusions and swaps per co-producer (FR-19) |

**Exceptions and details explored (TP6, "Explore"):** a date with no subscriptions to the farm · a product missing
for everyone · more than subscribed · a co-producer who subscribes to two farms (only this farm's lines are shown) ·
recording twice or correcting · a line sent twice or not sent · a person of the farm without DELIVERIES · a draft
period · a co-producer changing the subscription before its first delivery (story file, A3).

**Outcome of the MVP slice:** at the end of Sprint 1 the producer records each delivery in a few clicks (only the
changes are typed), and the AMAP Manager sees the value really delivered per producer (K1).

## Prioritisation Rationale – proposal (MoSCoW)

- **MVP (Must).** It is the brief's story, and step 9 of the Sprint Review demo; without it K1 (US7, Must) stays at
  "por registar". Starting from the subscribed quantity keeps the producer's work small (TP1 NFR-02: frequent producer
  tasks in 2 minutes or less). Recording the whole date at once (O4) keeps K1 consistent. Effort: small (no database
  change: the column existed since US4; one service, three REST routes, one screen).
- **MVI1 (Should).** Telling the co-producers and the basket composition per date are valuable, but the brief's US6
  does not ask them and the client did not say who must be informed (plan Q5).
- **MVI2 (Could).** Absences, collection confirmation and compensation are TP1 requirements (FR-26 to FR-28) with
  their own rules to agree with the client.
- **Backlog (Won't, this sprint).** Weighed products need a pricing decision (domain model open question 2); exports
  and exclusions are not needed for the demo.

## Acceptance Criteria

Each criterion has at least one automated test (`app/backend/tests/delivery.test.ts`, 15 tests).

1. **AC1** The producer sees its deliveries in a period (one per delivery date with subscriptions to its farm) and, for one delivery, each co-producer's line with item, subscribed quantity and delivered quantity. Another farm's subscriptions are not shown.
2. **AC2** The producer records the whole delivery (200): one delivered quantity per line; it is marked recorded and can be corrected by recording it again. Lines missing → 422, nothing saved.
3. **AC3** Quantities may be more or less than subscribed, with no limit; 0 = not delivered. Only whole numbers from 0; lines not in the delivery or repeated are refused (422).
4. **AC4** Delivered quantities do not change the amounts to pay (US5); K1 (US7) shows the delivered value; K2 keeps the subscribed value.
5. **AC5** Only the farm's people with DELIVERIES read and record its deliveries (403 for another farm, a farm person without DELIVERIES, the AMAP Manager and a co-producer; 401 without a session); 404 unknown period or date; 409 period not open.

## Assumptions

| # | Assumption | Status |
|---|---|---|
| A1 | Delivered quantities are whole units of the offer, like the subscribed ones | Provisional |
| A2 | A delivery can be recorded before its date and corrected while the period is open (O1) | Decided by João (11/12) |
| A3 | Nobody is notified of a change in Sprint 1 (O3) | Decided by João (11/12); backlog |
| A4 | A farm that stopped supplying the AMAP still records the deliveries already subscribed | Provisional |

## Screenshots

Taken in Chromium with the demo data (plan 2.2), files in `docs/tp2/sprint1_report/img/`:

1. `us6_deliveries_list.png`: *Figure 7.6.1: BioGoods' deliveries in the period January–June 2027, none recorded.*
2. `us6_record_delivery.png`: *Figure 7.6.2: recording the delivery of 12/01/2027: Luisa's eggs 0 instead of 1 ("faltou").*
3. `us6_delivery_recorded.png`: *Figure 7.6.3: the delivery recorded, with one line changed.*
4. `us6_record_delivery_phone.png`: *Figure 7.6.4: the same window on a phone.*
5. `us6_k1_after_delivery.png`: *Figure 7.6.5: KPI K1 (US7) after the delivery: 33,00 € delivered by BioGoods on 12/01.*
