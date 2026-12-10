# 6.5 Product Delivery (activity diagram draft)

**Owner:** João · **Status:** draft written by Bruno with Claude Code on 10/12, before US6 has code, for João to
review and change. It uses only what is already decided (brief, domain model, Sprint 1 plan); the points still open
are marked **to decide** and listed at the end.

On a delivery date, the producer records what it actually delivered to each co-producer, changing the subscribed
quantities up or down to match the real production (US6).

- **Authorised:** the people of the farm with the **DELIVERIES** permission (task T6, FarmRole, domain model D6), for
  their own farm's subscriptions only. The AMAP Manager reads the result (US7).
- **Notifications:** none asked by the brief's US6. Telling the co-producer about a change is **to decide** (O3).
- **Precondition:** the period is open (US2) and co-producers subscribed to the farm's offer for that date (US4).

Rules already decided: the delivered quantity is kept next to the subscribed one in the **SubscriptionLine** (domain
model D9); changes may be positive or negative, with no limit (plan Q5); they do **not** change the amounts to pay or
receive, because co-producers share the production risk and the producer compensates in kind later (plan Q3, US5
AC5). The delivered value (delivered quantity × reference price) feeds KPI K1 (US7).

```mermaid
flowchart TD
    subgraph F["Producer (authorised: farm people with DELIVERIES, T6)"]
        A([Start]) --> B[Open 'Entregas' and choose the period and a delivery date]
        B --> L[See the subscribed lines of that date,<br/>by co-producer: offer and subscribed quantity]
        L --> Q[Confirm each delivered quantity, or change it:<br/>less if missing, more if extra]
        Q --> S[Press 'Registar entrega']
    end
    subgraph SY["System"]
        S --> V0{Farm person with<br/>DELIVERIES for this farm?}
        V0 -->|no| FB[Reject: 403]
        V0 -->|yes| V1{Lines of this farm's<br/>subscriptions, on this date?}
        V1 -->|no| C1[Reject: 404 / 409]
        V1 -->|yes| V2{Every quantity a<br/>number, 0 or more?}
        V2 -->|no| E[Reject: 400 with the reason]
        V2 -->|yes| SV[Save the delivered quantity<br/>of each SubscriptionLine]
        SV --> OK[Answer 200: subscribed and delivered<br/>quantities, the differences marked]
    end
    OK --> T[See the delivery recorded; it can be corrected later: to decide, O1]
    T --> Z([End: K1 shows the delivered value, US7])
    C1 --> B
    E --> Q
    FB --> Z
```

Notes:

- A line with no delivered quantity yet counts as "not recorded" in K1 (US7), not as zero delivered.
- Compensating a missing item later (TP1 FR-26) is in the backlog; the difference recorded here is what it would use.

## To decide (owner and group)

| # | Question | Why it matters |
|---|---|---|
| O1 | Can a delivery be recorded before its date, and corrected after it was recorded? | A producer may prepare the list before the day; mistakes happen |
| O2 | Is the default delivered quantity the subscribed one (only the changes are typed) or empty? | Saves typing on every delivery; K1 shows "not recorded" until it is saved |
| O3 | Is the co-producer told when what they get differs from what they subscribed? Who else must be informed? | Plan Q5 asked it; the client did not answer who must be informed |
| O4 | Is a delivery recorded per delivery date (all co-producers at once) or per co-producer? | Shapes the screen and the REST resource |
