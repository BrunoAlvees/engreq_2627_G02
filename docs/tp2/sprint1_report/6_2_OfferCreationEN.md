# 6.2 Offer Creation (activity diagram draft)

**Owner:** Leonor · **Status:** draft. Authorisation depends on task T6 (authentication and roles, João); until then the producer is chosen on the screen.

The producer creates (and, while the period is open, changes) its offer for a subscription period (US3): which catalogue items on which delivery dates, and the payment options.

- **Authorised:** the farm's producer (later, people with the matching FarmRole, domain model D6). The AMAP Manager only opens the period (US2).
- **Notifications:** none in this process. The producers were already notified by email when the AMAP Manager opened the period (US2). Co-producers will see the offer when they subscribe (US4).
- **Precondition:** the period is **open** and has delivery dates (US2); the producer has a catalogue (US1).

```mermaid
flowchart TD
    subgraph P["Producer (authorised: the farm's producer)"]
        A([Start: email says the period is open]) --> B[Choose the AMAP and an open period]
        B --> C[Tick, for each catalogue item, the delivery dates]
        C --> D[Add payment options: method and instalments, 1 = in full]
        D --> E[Save the offer]
    end
    subgraph S["System"]
        B --> V0{Period exists<br/>and is open?}
        V0 -->|no| R0[Reject: 404 or 409 PERIOD_NOT_OPEN]
        E --> V1{Already has an offer<br/>in this period?}
        V1 -->|yes, and it is a new offer| R1[Reject: 409 OFFER_ALREADY_EXISTS<br/>the producer edits the existing one]
        V1 -->|no, or editing| V2{Valid?<br/>at least one line with dates of this period,<br/>own catalogue items, no repeats,<br/>at least one payment option,<br/>instalments whole number from 1}
        V2 -->|no| R2[Reject: 422 with the reason]
        V2 -->|yes| OK[Save the offer: lines and payment options]
    end
    R0 --> B
    R1 --> B
    R2 --> C
    OK --> L[The offer is shown; the producer can change it while the period is open]
    L --> Z([End: co-producers will see it in US4])
```
