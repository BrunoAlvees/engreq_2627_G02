# 6.2 Offer Creation (activity diagram draft)

**Owner:** Leonor · **Status:** draft, updated 09/12 with sign-in and access rules (task T6), the supplier check (P6) and the payment schedules (D14).

The producer creates (and, while the period is open, changes) its offer for a subscription period (US3): which catalogue items on which delivery dates, and when the co-producer can pay.

- **Authorised:** a person signed in who works on the farm with the **OFFER** permission of its FarmRole (domain model D6; rule in `access/policy.ts`). Without a session: 401; without the permission: 403 `FORBIDDEN`. The farm must also be an **active supplier of the period's AMAP** (P6): 403 `NOT_AN_AMAP_SUPPLIER` otherwise. The AMAP Manager only opens the period (US2).
- **Notifications:** none in this process. The producers were already told by email when the AMAP Manager opened the period (US2). Co-producers will see the offer when they subscribe (US4).
- **Precondition:** the period is **open** and has delivery dates (US2); the farm has a catalogue (US1).

```mermaid
flowchart TD
    subgraph P["Producer (signed in, farm member with OFFER permission)"]
        A([Start: email says the period is open]) --> B[Open Period offer and choose the open period]
        B --> C[For each catalogue item, switch on the delivery dates]
        C --> D[Tick the payment options: in full before the first delivery,<br/>monthly in N instalments, at each delivery]
        D --> E[Save the offer]
    end
    subgraph S["System"]
        B --> V0{Period exists<br/>and is open?}
        V0 -->|no| R0[Reject: 404 or 409 PERIOD_NOT_OPEN]
        E --> V00{Signed in, OFFER permission,<br/>farm supplies this AMAP?}
        V00 -->|no| R00[Reject: 401 or 403]
        V00 -->|yes| V1{Already has an offer<br/>in this period?}
        V1 -->|yes, and it is a new offer| R1[Reject: 409 OFFER_ALREADY_EXISTS<br/>the producer changes the existing one]
        V1 -->|no, or changing| V2{Valid?<br/>at least one line with dates of this period,<br/>own catalogue items, no repeats,<br/>at least one payment option,<br/>monthly instalments 2 or more}
        V2 -->|no| R2[Reject: 422 with the reason]
        V2 -->|yes| OK[Save the offer: lines and payment options]
    end
    R0 --> B
    R00 --> B
    R1 --> B
    R2 --> C
    OK --> L[The offer is shown; the producer can change it while the period is open]
    L --> Z([End: co-producers will see it in US4])
```
