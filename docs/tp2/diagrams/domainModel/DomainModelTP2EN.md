# Domain model – TP2, Sprint 1

**Author:** Bruno Alves · **Updated:** 02/12/2026 · **Status:** validated with the professor on 02/12/2026 (catalogue and producer); open questions still to validate with the client
**Scope:** what the 7 Sprint 1 user stories need ([brief](../../../briefs/engreq_tp2_2026_27.pdf), section 1.3). Answers task T3 of the [Sprint 1 plan](../../Sprint1PlanEN.md) and the [TP1 defence recommendations](../../recommendations/RecomendacoesDefesaTP1PT.md) (points 1 to 4 and 6).
**Files:** [editable diagram (draw.io)](DomainModelTP2EN.drawio) · [image](DomainModelTP2EN.png) · [PDF](ModeloDominioTP2.pdf) · [Word with explanation (PT)](ModeloDominioTP2.docx)

![Sprint 1 domain model](DomainModelTP2EN.png)

Static model: classes and associations only, no attributes (attributes and their types go in a separate table, to do). Behaviour (notifications, calculations, delivery) belongs to the activity diagrams.

## How to read it

| Area (colour) | Classes | US |
|---|---|---|
| Platform (lilac) | **FAIRAdministrator** authorises each AMAP: the platform hosts several AMAPs (brief objective, NFR-22) | — |
| People (pink) | A **Person** can be an AMAPManager, CoProducer, FarmMember or FAIRAdministrator. **Producer** is the farm (an organisation), not a person. Each Producer defines its own **FarmRoles** (sets of permissions) and assigns them to the people who work there | US1, US3, US6 |
| Catalogue (orange) | **Product** = what is produced (potato), classified by **ProductType** and **ProductFamily**. **Offer** = what is sold: a **SimpleOffer** (one product in one packaging, e.g. 500 g box) or a **Basket** (vegetable basket), which has a **BasketComposition** for each delivery date, made of **BasketLines** (SimpleOffer × quantity) | US1 |
| Period and offer (green) | **SubscriptionPeriod** with its **DeliveryDates**. **PeriodOffer** = what one producer offers in one period, with **PeriodOfferLines** (offer × dates) and **PaymentOptions** | US2, US3 |
| Subscription and accounts (blue) | **Subscription** with **SubscriptionLines** (offer line × date, subscribed and delivered quantity), **Payments** and the chosen payment option. **AccountStatement** carries the balance to the next period | US4, US5, US6 |

**Calculated, not stored:** KPIs (US7), harvest list (BasketLines × subscriptions, per Product and date) and packing list (per co-producer).

## Decisions and why

| # | Decision | Source |
|---|---|---|
| D1 | **Product** (what is produced) separate from **Offer** (what is sold) | Professor, 02/12; defence feedback: break the basket down to know "how many kg of potatoes" (KPIs, production) |
| D2 | **ProductFamily** and **ProductType** as classes, not text | Professor, 02/12: search filters and KPIs |
| D3 | **SimpleOffer** = product + packaging (500 g box, bunch, unit); another size is another SimpleOffer | Professor, 02/12; replaces the TP1 *Variant* |
| D4 | Abstract **Basket** with one **BasketComposition** per date; lines point to SimpleOffers, some by weight and some by unit | Professor, 02/12; US1 (composite basket); TP1 RF04 (contents at each delivery) |
| D5 | Each basket belongs to **one producer** | US1: "catalogue of products **I produce**" |
| D6 | **Producer = farm**, with **configurable FarmRoles** assigned to people | Professor, 02/12; defence feedback: consider the people who work in the field |
| D7 | **PeriodOffer** for the US3 offer, since "Offer" now means what is sold | Avoid two concepts with the same name |
| D8 | Season, frequency and dates live in the **PeriodOffer**, not in the catalogue | US3: the producer picks the dates; Daniel Martins (Quinta da Serrinha): quarterly deliveries |
| D9 | Subscribed and delivered quantity in the **SubscriptionLine** | US6: change delivered quantities against the subscription |
| D10 | The balance is carried by the **AccountStatement** | US5: "balances carried over from previous periods" |
| D11 | Out of Sprint 1 (backlog): FAIR charges, exclusions/allergies and per-co-producer substitutions | None of the 7 US asks for them |

## Names against the TP1 glossary (glossary to update)

| TP1 | TP2 | Why |
|---|---|---|
| Cycle | SubscriptionPeriod | Term used in the TP2 brief ("período de subscrição") |
| Basket / Basket contents | Basket / BasketComposition | Contents become a class per date |
| Variant | SimpleOffer | Each packaging/size is an offer |
| — | Product, ProductType, ProductFamily, Offer, PeriodOffer, FarmMember, FarmRole | New terms |

## Open questions (for the client)

1. Do co-producers pay the producer or the AMAP, which then pays the producers? (affects AccountStatement)
2. Are there variable-weight products (price per kg settled at delivery)?
3. Which minimum permissions do FarmRoles need in Sprint 1?
4. Do exclusions (allergies) enter Sprint 1 or stay in the backlog?
