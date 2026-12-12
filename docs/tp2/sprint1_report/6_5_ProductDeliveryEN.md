# 6.5 Product Delivery (activity diagram)

**Owner:** João · **Status:** first draft by Bruno; reviewed and
updated by João to match what was built (US6 – Delivery Registration, branch `us6-delivery-registration`).
Open points O1 to O4 are decided below. Details: [US6 story file](../../../_bmad-output/implementation-artifacts/us6-delivery-registration.md).

On a delivery date, the producer records what it actually delivered to each co-producer, changing the subscribed
quantities up or down to match the real production (US6).

- **Authorised:** the people of the farm with the **DELIVERIES** permission (task T6, FarmRole, domain model D6), for
  their own farm's subscriptions only. The AMAP Manager reads the result (US7, K1).
- **Notifications:** none (O3).
- **Precondition:** the period is open (US2) and co-producers subscribed to the farm's offer for that date (US4).

Rules: the delivered quantity is kept next to the subscribed one in the **SubscriptionLine** (domain model D9);
changes may be positive or negative, with no limit (plan Q5); they do **not** change the amounts to pay or receive,
because co-producers share the production risk and the producer compensates in kind later (plan Q3, US5 AC5). The
delivered value (delivered quantity × reference price) feeds KPI K1 (US7).

```mermaid
flowchart TD
    subgraph F["Producer (authorised: farm people with DELIVERIES, T6)"]
        A([Start]) --> B[Open 'Entregas', choose the period<br/>one farm, AMAP or open period is taken directly]
        B --> L[See the deliveries of the period, one per date:<br/>co-producers, subscribed, delivered, status]
        L --> R[Press 'Registar entrega' or 'Corrigir' on a date]
        R --> Q[See every co-producer's line, starting with the subscribed quantity;<br/>change it: less or 0 if missing, more if extra]
        Q --> S[Press 'Registar entrega']
    end
    subgraph SY["System"]
        S --> V0{Farm person with<br/>DELIVERIES for this farm?}
        V0 -->|no| FB[Reject: 403]
        V0 -->|yes| V1{Period and date exist,<br/>with this farm's subscriptions?}
        V1 -->|no| C1[Reject: 404]
        V1 -->|yes| V3{Period open?}
        V3 -->|no| C2[Reject: 409]
        V3 -->|yes| V2{One whole number from 0<br/>for every line of the delivery?}
        V2 -->|no| E[Reject: 422 with the reason]
        V2 -->|yes| SV[Save the delivered quantity<br/>of each SubscriptionLine]
        SV --> OK[Answer 200: subscribed and delivered quantities]
    end
    OK --> T[See the delivery 'Registada', with the lines changed;<br/>it can be corrected the same way]
    T --> Z([End: K1 shows the delivered value, US7])
    C1 --> B
    C2 --> B
    E --> Q
    FB --> Z
```

Notes:

- A delivery not recorded yet shows "por registar" in K1 (US7), not zero delivered.
- The whole delivery is sent at once, so a producer's delivery on one date is never half recorded.
- Compensating a missing item later (TP1 FR-26) is in the backlog; the difference recorded here is what it would use.

## Decisions (João, 11/12)

| # | Question | Decision |
|---|---|---|
| O1 | Can a delivery be recorded before its date, and corrected after it was recorded? | Yes to both, while the period is open: the producer may prepare it the day before, and the demo records 12/01/2027 on 13/12/2026. Correcting is recording again (PUT) |
| O2 | Is the default delivered quantity the subscribed one or empty? | The screen starts with the subscribed quantity, so only changes are typed; nothing is stored until the producer saves, so K1 shows "por registar" until then |
| O3 | Is the co-producer told when what they get differs from what they subscribed? | Not in Sprint 1 (not in the brief's US6, and the client did not say who must be informed): backlog |
| O4 | Is a delivery recorded per delivery date or per co-producer? | Per delivery date, every co-producer at once (mockups D06 and M10; demo step 9). REST resource: `/producers/{id}/subscription-periods/{id}/deliveries/{deliveryDateId}` |
