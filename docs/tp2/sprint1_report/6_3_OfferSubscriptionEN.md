# 6.3 Offer Subscription (activity diagram draft)

**Owner:** Jakub · **Status:** draft written by Bruno with Claude Code on 10/12, before US4 has code, for Jakub to
review and change. It uses only what is already decided (brief, domain model, Sprint 1 plan); the points still open
are marked **to decide** and listed at the end.

The co-producer subscribes to the offers that the producers made for an open subscription period (US3): for each
producer, which offer lines on which delivery dates and in what quantity, and one of that producer's payment options
(US4).

- **Authorised:** a co-producer of the period's AMAP (task T6, `coProducerOf`). The AMAP Manager and the producers
  only read the subscriptions (US5, US6, US7).
- **Notifications:** none asked by the brief's US4. A confirmation to the co-producer or a notice to the producer is
  **to decide** (O3).
- **Precondition:** the period is **open** (US2) and at least one producer that supplies the AMAP (P6) has an offer
  for it (US3).

Rules already decided: one **Subscription** per **PeriodOffer**, so a co-producer who buys from two producers has two
subscriptions (domain model D15); each **SubscriptionLine** is one offer line on one of its delivery dates, with the
subscribed quantity (D9); the chosen **PaymentOption** must belong to the subscribed offer (D15) and says when the
co-producer pays: upfront, monthly in instalments or at each delivery (D14). The value subscribed = quantity ×
catalogue reference price (plan 2.1); it is what US5 charges.

```mermaid
flowchart TD
    subgraph C["Co-producer (authorised: co-producer of the period's AMAP, T6)"]
        A([Start]) --> B[Open the subscription screen: the AMAP's open period is shown]
        B --> P[Choose a producer's offer]
        P --> L[For each offer line, choose the delivery dates<br/>and the quantity for each date]
        L --> O[Choose one of the producer's payment options:<br/>upfront, monthly in N instalments, at each delivery]
        O --> S[Press 'Subscrever']
    end
    subgraph SY["System"]
        S --> V0{Co-producer of the<br/>period's AMAP?}
        V0 -->|no| FB[Reject: 403]
        V0 -->|yes| V1{Period open and the<br/>offer of this period?}
        V1 -->|no| C1[Reject: 409]
        V1 -->|yes| V2{Already subscribed<br/>to this offer?}
        V2 -->|yes| C2[Change the existing subscription<br/>or reject: to decide, O1]
        V2 -->|no| V3{Valid? at least one line;<br/>lines and dates of this offer;<br/>quantities greater than 0;<br/>payment option of this offer}
        V3 -->|no| E[Reject: 400 / 422 with the reason]
        V3 -->|yes| SV[Save the Subscription with its<br/>SubscriptionLines and chosen PaymentOption]
        SV --> OK[Answer 201: subscribed value per date<br/>and in total, and the payment schedule]
    end
    OK --> M{Another producer?}
    M -->|yes| P
    M -->|no| Z([End: the manager calculates the amounts, US5])
    C1 --> B
    E --> L
    FB --> Z
    C2 --> L
```

Notes:

- The delivered quantity of each line starts empty; the producer records it in US6.
- **Payments.** US5 needs the payments made (Payment, "paid by"). Who records a payment, and when, is **to decide**
  (O2): the co-producer, the manager or the farm. The amount due does not depend on the option, only when it is paid
  (US5 assumption A7).

## To decide (owner and group)

| # | Question | Why it matters |
|---|---|---|
| O1 | Can the co-producer change or cancel a subscription while the period is open? Until when? | US3 lets the producer change the offer while the period is open; US5 recalculates at any time |
| O2 | Who records the payments (Payment) and when? | US5 deducts the payments made; without them every balance is the full amount |
| O3 | Does anyone get a notification (confirmation to the co-producer, notice to the producer)? | The diagram must show it (brief, section 6: authorisations and notifications) |
| O4 | Is there a maximum quantity per line (what the producer can produce)? | The offer (US3) has no quantity limit today |
