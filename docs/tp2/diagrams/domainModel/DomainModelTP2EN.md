# Domain model – TP2, Sprint 1

**Author:** Bruno Alves · **Updated:** 03/12/2026 · **Status:** validated with the professor on 02/12/2026 (catalogue and producer); open questions still to validate with the client
**Scope:** what the 7 Sprint 1 user stories need ([brief](../../../briefs/engreq_tp2_2026_27.pdf), section 1.3). Answers task T3 of the [Sprint 1 plan](../../Sprint1PlanEN.md) and the [TP1 defence recommendations](../../recommendations/RecomendacoesDefesaTP1PT.md) (points 1 to 4 and 6).
**Files:** [editable diagram (draw.io)](DomainModelTP2EN.drawio) · [image](DomainModelTP2EN.png) · [PDF](ModeloDominioTP2.pdf) · [Word with explanation (PT)](ModeloDominioTP2.docx)

![Sprint 1 domain model](DomainModelTP2EN.png)

Static model: classes and associations only, no attributes (attributes and their types go in a separate table, to do). Behaviour (notifications, calculations, delivery) belongs to the activity diagrams.

## How to read it

| Area (colour) | Classes | US |
|---|---|---|
| Platform (lilac) | **FAIRAdministrator** authorises each AMAP: the platform hosts several AMAPs (brief objective, NFR-22) | — |
| People (pink) | A **Person** can be an AMAPManager, CoProducer, FarmMember or FAIRAdministrator. **Producer** is the farm (an organisation), not a person. Each Producer defines its own **FarmRoles** (sets of permissions) and assigns them to the people who work there | US1, US3, US6 |
| Catalogue (orange) | **Product** = what is produced (potato), classified by **ProductType** and **ProductFamily**. **Offer** = what is sold: a **SimpleOffer** (one product in one packaging, e.g. 500 g box) or a **Basket** (vegetable basket), which has a **BasketComposition** for each delivery date, made of **BasketLines** (Product × quantity) | US1 |
| Period and offer (green) | **SubscriptionPeriod** with its **DeliveryDates**. **PeriodOffer** = what one producer offers in one period, with **PeriodOfferLines** (offer × dates) and **PaymentOptions** | US2, US3 |
| Subscription and accounts (blue) | **Subscription** to one PeriodOffer, with **SubscriptionLines** (offer line × date, subscribed and delivered quantity), **Payments** and the chosen payment option. **AccountStatement** belongs to one CoProducer *or* one Producer, for one SubscriptionPeriod, and carries the balance to the next period | US4, US5, US6 |

**Calculated, not stored:** KPIs (US7), harvest list (BasketLines × subscriptions, per Product and date) and packing list (per co-producer).

## Decisions and why

| # | Decision | Source |
|---|---|---|
| D1 | **Product** (what is produced) separate from **Offer** (what is sold) | Professor, 02/12; defence feedback: break the basket down to know "how many kg of potatoes" (KPIs, production) |
| D2 | **ProductFamily** and **ProductType** as classes, not text | Professor, 02/12: search filters and KPIs |
| D3 | **SimpleOffer** = product + packaging (500 g box, bunch, unit); another size is another SimpleOffer | Professor, 02/12; replaces the TP1 *Variant* |
| D4 | Abstract **Basket** with one **BasketComposition** per date; each **BasketLine** points to a **Product** with a quantity (kg or units), so KPIs and the harvest list count products directly (e.g. kg of potatoes) | Professor, 02/12 and Bruno, 03/12 (BasketLine → Product); US1 (composite basket); TP1 RF04 (contents at each delivery); defence recommendation 2 |
| D5 | Each basket belongs to **one producer** | US1: "catalogue of products **I produce**" |
| D6 | **Producer = farm**, with **configurable FarmRoles** assigned to people | Professor, 02/12; defence feedback: consider the people who work in the field |
| D7 | **PeriodOffer** for the US3 offer, since "Offer" now means what is sold | Avoid two concepts with the same name |
| D8 | Season, frequency and dates live in the **PeriodOffer**, not in the catalogue | US3: the producer picks the dates; Daniel Martins (Quinta da Serrinha): quarterly deliveries |
| D9 | Subscribed and delivered quantity in the **SubscriptionLine** | US6: change delivered quantities against the subscription |
| D10 | The balance is carried by the **AccountStatement** | US5: "balances carried over from previous periods" |
| D11 | Out of Sprint 1 (backlog): FAIR charges, exclusions/allergies and per-co-producer substitutions | None of the 7 US asks for them |
| D12 | Only plain associations, no composition (ProductFamily/ProductType/Product, Basket/BasketComposition/BasketLine, SubscriptionPeriod/DeliveryDate, Subscription/SubscriptionLine, PeriodOffer/PeriodOfferLine/PaymentOption) | Bruno, 03/12: do not assume ownership/lifecycle rules the client has not stated |
| D13 | **AccountStatement** linked to **CoProducer** and to **Producer** (one of the two) | Bruno, 03/12: US5 calculates what each co-producer pays and what each producer receives |
| D14 | **PaymentOption** (when the co-producer pays: in full before the first delivery, monthly in a number of instalments, or at each delivery) belongs to the producer's **PeriodOffer** | Brief, US3: the producer defines "as formas de pagamento e o seu fracionamento"; US4: the co-producer chooses among the available options. **Changed by Bruno, 09/12:** the option no longer names a means of payment (MB Way, transfer): the client accepted on 10/11 that payments go through a payment provider, so the means belongs to the platform. The three schedules come from the interviews (Serrinha paid before, 06/10; BioGoods monthly, 29/09; paying for what was delivered, 06/10). Classes and associations unchanged |
| D15 | A **Subscription** is for one **PeriodOffer** (one producer); a co-producer who subscribes to several producers has several Subscriptions | Brief, US4: "subscrever a oferta criada pelos Produtores"; the chosen PaymentOption must belong to the subscribed offer |
| D16 | A **Payment** of a **Subscription** records its amount, date and means (`method`: through the payment provider, or cash, MB WAY to the farmer or bank transfer). The due dates of the payments are not a class: they follow from the chosen **PaymentOption** and the **DeliveryDates** of the subscription (in full by the first delivery; monthly, the first by the first delivery and then once a month; at each delivery, on that day), and a payment not made by its date is overdue | Bruno, 10/12, while building US4. Brief, US4: the co-producer chooses "a forma e o fracionamento do pagamento"; US5: the calculation counts "os pagamentos realizados". TP1 SRS: FR-33 (Must) "tracking payments: status per co-producer, late payments" and its acceptance criterion "management can manually record payments made outside the platform (e.g. cash)" ([RF05](../../../tp1/requirements/RF05_PagamentosFaturacaoEN.md)); today each producer is paid directly, some at each delivery (RF05). This refines D14: the provider is the normal way, the management records the rest, otherwise the US5 balances would be wrong. Classes and associations unchanged; new attribute only |
| D17 | A **SubscriptionPeriod** may have a **subscription deadline** (`subscriptionDeadline`), set by the AMAP management before the first DeliveryDate: until it, co-producers subscribe, change or cancel their Subscriptions; after it, they cannot, so the producers know what to plant and harvest. Without one, a Subscription can be changed until the day before its own first delivery | Bruno, 10/12, while building US4. TP1 SRS: FR-17 (Must) "subscription cycles with a configurable length, an opening date and a subscription deadline" and FR-20 (Should) "apply subscription deadlines" ([RF03](../../../tp1/requirements/RF03_CiclosSubscricoesEN.md)); interview 06/10: "orders until the 4th, first delivery on the 7th". After the deadline, a change becomes a request the management approves (FR-20, RF01 withdrawal): not built in Sprint 1. New attribute only |
| D18 | A **SubscriptionPeriod** is paid within the period: a monthly **PaymentOption** may have at most as many instalments as fit between the period's first DeliveryDate and its end date (first instalment by the first delivery, then the same day of each following month); a Subscription that starts later has fewer, larger instalments, so none is due after the period ends | Bruno, 10/12: a 3-month period offered 6 monthly instalments, the last due 3 months after the last delivery. Refines D14 and D16; classes and associations unchanged |
| D19 | A **SubscriptionLine** keeps the reference price agreed when the offer was subscribed (`referencePrice`, Money): a later change of the catalogue price does not change what is owed. An offer added to a Subscription afterwards takes the price of that day | Leonor, 29/12, found while reviewing: raising a basket price changed the total of existing subscriptions. Replaces the Sprint 1 rule "current catalogue reference prices"; to be confirmed with Bruno (model) and Jakub (US4). New attribute only |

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
