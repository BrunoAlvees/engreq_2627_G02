# 3 Product Backlog and Story Map

**Owner:** Jakub (plan task T2, report item R3).
**Base:** the seven user stories of the [TP2 brief](../../briefs/engreq_tp2_2026_27.pdf) (section 1.3). Supported by the
[Sprint 1 plan](../Sprint1PlanEN.md), the client answers Q1 to Q7, the per-story maps in section 7 and the TP1 SRS
(requirement IDs FR-xx, NFR-xx).

## 3.1 Story Map

The map was built with the story mapping steps of classes TP6/TP7:

1. **Backbone.** The seven user stories of the brief, in the brief's order. From left to right they are one
   subscription period of an AMAP: the producer defines the catalogue, the manager opens a period, the producer makes an
   offer, the co-producer subscribes and pays, the manager calculates the amounts, the producer delivers, and the manager
   reads the KPIs. The colour of each column is its persona.
2. **Tasks.** Under each user story, the tasks that make it work. They come from the brief's sentence (e.g. US1: name,
   description, photo, reference price, delivery unit; simple or composite product), refined with the domain model and
   the client answers.
3. **Slices.** The four levels the brief asks for (section 1.3, item 5b): **MVP** = Sprint 1, **MVI1** = Sprint 2,
   **MVI2** = Sprint 2 if capacity remains, **Backlog** = not planned in this project. The lines mark the two releases.

![Story map of the seven user stories of the TP2 brief, sliced into MVP (Sprint 1), MVI1 and MVI2 (Sprint 2) and backlog](img/story_map.png)

*Drawn in draw.io (diagrams.net, free). Source file: [img/story_map.drawio](img/story_map.drawio).*

### 3.1.1 MVP tasks per user story (Sprint 1)

| US | Persona | Owner | The brief asks for (section 1.3) | MVP tasks |
|---|---|---|---|---|
| US1 | Producer | Leonor | A catalogue with name, short description, photo, reference price and delivery units; simple or composite products | Product with name, description, photo, type and unit; simple offer with packaging and reference price; basket made of catalogue products with quantities; edit and delete |
| US2 | AMAP Manager | Liane | A subscription period with a duration, start and end dates and delivery dates inside it; the producers notified automatically | The farms that supply the AMAP; period with start and end, no overlap with another period; delivery dates inside the period, one by one or repeated (e.g. every Tuesday); opening the period sends an email to the farms; optional subscription deadline |
| US3 | Producer | Leonor | An offer in the period: delivery dates, catalogue products on each date, payment forms and their split | Products and baskets from the catalogue, each on its delivery dates; payment options upfront, in monthly instalments or per delivery; the offer can change until someone subscribes |
| US4 | Co-producer | Jakub | Subscribe to the offers: products and quantities on each date, payment form and split from the options offered | One form with every farm of the period, quantity per product and date; payment option; change or cancel until the deadline or the first delivery; pay in the app (card, MB WAY, Multibanco; Stripe test mode); the manager follows the payments and records those made in cash |
| US5 | AMAP Manager | Bruno | Trigger the calculation of what co-producers pay and producers receive, from subscriptions and payments, with balances from earlier periods | Calculation per period on the manager's request; amount per co-producer and per producer; balance = previous balance + value subscribed − payments |
| US6 | Producer | João | Deliver the subscribed products, changing the quantities up or down | Deliveries of the farm per delivery date; delivered quantity per co-producer, starting from the subscribed one; more, less or 0 (missing); a delivery can be corrected later |
| US7 | AMAP Manager | João | KPIs, e.g. value delivered per producer and average value subscribed per co-producer, per delivery and per period | K1 value delivered per producer and K2 average value subscribed per co-producer, per delivery and per period |

Two tasks every user story needs are planned with the MVP: **sign-in and roles** (task T6: FAIR administrator, AMAP
Manager, Co-producer and the people of a farm), and the **FAIR administration** of AMAPs and farms. They are not columns
of the map because they are not user activities of the brief.

## 3.2 Product Backlog

### 3.2.1 Sprint 2: MVI1 and MVI2

Each item continues one user story of the brief and sits in that column of the map. Sizes are estimated with Planning
Poker at Sprint 2 Planning (14/12).

| ID | Slice | US | Item | Persona | Source |
|---|---|---|---|---|---|
| B-01 | MVI1 | US1 | Basket content per delivery date (the content changes with the season) | Producer | Client answer Q1; domain model D4 |
| B-02 | MVI1 | US2 | Change the dates of an open period; the farms are told | AMAP Manager | Section 7.2; FR-35 |
| B-03 | MVI1 | US2 | Each notification kept, with its result, and shown in the app | AMAP Manager, Producer | Section 7.2; FR-35 |
| B-04 | MVI1 | US3 | Delivery place and time in the offer | Producer, Co-producer | FR-24; plan 2.2 |
| B-05 | MVI1 | US4 | Safe payments: an instalment never charged twice, a payment never lost when the browser does not come back from Stripe | Co-producer | US4 code review, D2 and D3 |
| B-06 | MVI1 | US4 | The manager approves a change or exit after the deadline or the first delivery | AMAP Manager, Co-producer | FR-20; US4 story (phase 3) |
| B-07 | MVI1 | US5 | Statements saved in the database | AMAP Manager | Section 7.5 |
| B-08 | MVI1 | US5 | The co-producer reads their own statement; the producer sees the payments received | Co-producer, Producer | Section 7.5; FR-31, FR-33 |
| B-09 | MVI1 | US6 | Harvest list per delivery date for the field workers (K3) | Producer | Plan 2.1 (K3); TP1 defence recommendation 6 |
| B-10 | MVI1 | US6 | The co-producers are told what changed in their delivery | Co-producer | Section 7.6; FR-35 |
| B-11 | MVI1 | US7 | Delivery fulfilment rate per product (K4) | AMAP Manager, Producer | Plan 2.1 (K4) |
| B-12 | MVI2 | US1 | Search and filter the catalogue | Producer | Section 7.1 |
| B-13 | MVI2 | US2 | Push notifications and the choice of channel | Producer, Co-producer | Section 7.2; FR-38, NFR-15 |
| B-14 | MVI2 | US4 | An expired Multibanco reference stops counting as pending | Co-producer | US4 code review, D4 |
| B-15 | MVI2 | US5 | Export the statements (CSV) | AMAP Manager | Section 7.5 |
| B-16 | MVI2 | US5 | Payment requests and late-payment notices | Co-producer, AMAP Manager | Section 7.5; FR-31, FR-33 |
| B-17 | MVI2 | US6 | Absences and collection confirmation | Co-producer, Producer | Section 7.6; FR-27, FR-28 |
| B-18 | MVI2 | US6 | Compensate a missing item in a later delivery | Producer | Section 7.6; FR-26 |
| B-19 | MVI1 | US1 | Rename and delete product families and types (refused if a product still uses one) | Producer, FAIR | Sprint Review F5 |
| B-20 | MVI1 | US1 | The FAIR screen creates, renames and deletes product families and types | FAIR administrator | Sprint Review F5 |
| B-21 | MVI1 | US3 | Units shown in the interface language in the period offer ("1 dúzia", not "1 DOZEN") | Producer | Sprint Review F2 |
| B-22 | MVI1 | US6 | Decide whether a delivery may be recorded before its date | Producer | Sprint Review F3 |
| B-23 | MVI1 | US4 | Decide whether monthly instalments end at the co-producer's last delivery | Co-producer, AMAP Manager | Sprint Review F4 |

When the brief publishes the Sprint 2 user stories, they enter this backlog and are prioritised together with these
items.

### 3.2.2 Backlog (not planned in this project)

| US | Item | Source | Why not now |
|---|---|---|---|
| US1 | Seasonal availability of a product | Section 7.1 | The offer of each period already says what is available |
| US2 | Several pick-up points; WhatsApp notifications | Section 7.2; FR-24, NFR-15 | The pilot has one pick-up point; WhatsApp needs its business API |
| US3 | Capacity (maximum quantity) per delivery date | Section 7.3 | No need in the pilot |
| US4 | Exclusions and allergies per co-producer | FR-19 | Not in the domain model; a question for the client |
| US4 | One payment split among several farms | FR-32 | Needs a licensed payment provider with split payments |
| US5 | Weighed products and extras in the amount | Section 7.5; domain model open question 2 | Pricing rule not agreed with the client |
| US6 | Export of the deliveries | Section 7.6; FR-42 | Low value for the pilot |
| US7 | Expected vs received revenue (K5) | Plan 2.1 | Lower value than K3 and K4 |

## 3.3 Prioritisation

**Technique.** Story mapping, which orders the work along one subscription period, combined with **MoSCoW**, which the
TP1 SRS already used (plan decision D4). The lecture on negotiation lists both among the prioritisation methods and
notes that teams usually combine techniques (lecture T4, prioritisation). They complement each other: story mapping
finds the MVP along the user's journey but does not weigh business value or complexity (its main limit in class TP6),
and MoSCoW states how much each item is needed. RICE (class TP5), the other option in D4, does not consider
dependencies (its main limit in TP5), while the seven user stories of the brief form one chain.

| Slice | MoSCoW | Rule |
|---|---|---|
| MVP | Must | A task of a brief user story, needed to run one whole subscription period |
| MVI1 | Must / Should | Makes a story safe or complete for its persona; needed soon or cheap |
| MVI2 | Could | Saves manual work; the period runs without it |
| Backlog | Won't (this project) | No need in the pilot, or depends on a rule that neither the brief nor the TP1 elicitation gives |

**Target outcome of the MVP slice** (class TP6 asks for one per release): AMAP Porto runs one whole subscription
period on the platform. Its success test is the Sprint Review demo (plan, section 2.2): it passes when every step,
from the catalogue to the KPIs, works on the screen for the persona named.

**Why the MVP holds these tasks.**

- **All seven user stories.** They are the brief's Sprint 1 and form one chain: no offer (US3) without a catalogue
  (US1) and a period (US2), no subscription (US4) without an offer, and no amounts (US5), deliveries (US6) or KPIs (US7)
  without subscriptions. Without one of them the period cannot run, so all seven are Must.
- **Inside each story, what the brief's sentence names**, plus what the next story needs: the farms that supply the AMAP
  (US2), so that the right producers are notified and make offers; the subscription deadline (US2, FR-17), so that the
  producers know the quantities before the first delivery; in-app payment (US4, FR-31 to FR-33), because US5 calculates
  the balances from the payments made.
- **Small tasks with a large saving:** edit and delete in the catalogue (a price changes), repeated delivery dates (a
  six-month period has about 26 weekly dates).

**Why MVI1.** It protects money and data, or answers a question every persona asks at once: payments charged twice or
lost (B-05) and statements lost on a restart (B-07) are risks; the harvest list (B-09) and the delivery place (B-04) are
what a farm and a co-producer need first; basket content per date (B-01) follows a client answer. Most items reuse the
MVP: the email of US2 for B-02, B-03 and B-10, the delivered quantities of US6 for B-11.

**Why MVI2.** These items save manual work, but the period runs without them. Most depend on an MVI1 item (B-13 on
B-03) or on rules the group still has to decide (absences, compensations, reminders).
