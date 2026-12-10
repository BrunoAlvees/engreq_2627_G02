# 6.4 Calculation of Amounts and Balances (activity diagram draft)

**Owner:** Bruno · **Status:** draft written by the hpserver agent (Claude Code) on 09/12; reviewed by Bruno on 10/12
against `main` (T6 access rule, payment options D14).

The AMAP Manager triggers the calculation of the amounts each Co-producer has to pay and each Producer has to
receive in a subscription period, and reads the resulting account statements (US5).
**Authorised:** only a manager of the period's AMAP, to calculate and to read (task T6): anyone else gets 403, and
without a session 401. The screen lists only the AMAPs the signed-in person manages.
**Notifications:** none in this process. The brief's US5 does not ask for one; sending the payment request to the
co-producers (TP1 FR-31) and the late-payment notices (FR-33) stay out of Sprint 1.

Rules (story file, AC1 to AC9): period amount = Σ subscribed quantity × catalogue reference price (plan Q4 and 2.1);
delivered quantities do not change it (Q3); **final balance = previous balance + period amount − payments**, and it
becomes the previous balance of the next open period of the same AMAP. Each payment counts for the producer of its
subscription (assumption A2, confirmed by Bruno on 08/12).

```mermaid
flowchart TD
    subgraph M["AMAP Manager (authorised: manager of the period's AMAP, T6)"]
        A([Start]) --> B[Open 'Contas e pagamentos' and choose one of the AMAPs they manage and an open period]
        B --> C{Period already<br/>calculated?}
        C -->|no| D[Press 'Calcular valores']
        C -->|yes| E[Press 'Recalcular valores' and confirm]
    end
    subgraph S["System"]
        D --> V0{Manager of the<br/>period's AMAP?}
        E --> V0
        V0 -->|no| FB[Reject: 403]
        V0 -->|yes| V1{Period exists?}
        V1 -->|no| NF[Reject: 404]
        V1 -->|yes| V2{Period is open?}
        V2 -->|no, draft| C1[Reject: 409 PERIOD_NOT_OPEN]
        V2 -->|yes| V3{Previous open period<br/>of the AMAP calculated<br/>or none?}
        V3 -->|no| C2[Reject: 409 PREVIOUS_PERIOD_NOT_CALCULATED]
        V3 -->|yes| R[Read the period's subscriptions<br/>and their payments]
        R --> V4{Quantities, prices<br/>and payments valid,<br/>in euros?}
        V4 -->|no| ERR[Reject: 422 INVALID_SUBSCRIPTION / INVALID_PAYMENT]
        V4 -->|yes| K[Take each holder's final balance<br/>from the previous open period]
        K --> CO[One statement per Co-producer:<br/>value subscribed from all producers,<br/>payments made, balance]
        K --> PR[One statement per Producer:<br/>value subscribed from it,<br/>payments on its subscriptions, balance]
        CO --> SV[Replace the period's statements]
        PR --> SV
        SV --> NX{Later open periods<br/>already calculated?}
        NX -->|yes| RC[Recalculate them in order<br/>with the new balances]
        NX -->|no| OK[Answer 201 first time / 200 recalculation]
        RC --> OK
    end
    OK --> T[See 'A pagar pelos coprodutores' and 'A receber pelos produtores':<br/>previous balance, period amount, payments, final balance, status]
    FB --> Z
    NF --> B
    C1 --> B
    C2 --> B
    ERR --> B
    T --> Z([End])
```

Notes:

- A holder with a non-zero balance and no subscription in the period still gets a statement, so the balance keeps
  being carried (assumption A4).
- Recalculating is allowed at any time (payments keep coming in); the later periods already calculated are
  recalculated in order so every carried balance stays right (assumption A5, confirmed by Bruno on 08/12).
- In Sprint 1 the subscriptions and payments come from US4 (Jakub). Until US4 is in `main` the source is empty, the
  amounts are zero and the screen says so (story file, A1). The same source feeds the KPIs of US7 (Sprint 1 plan,
  section 2.1, K1 and K2).
- The payment option of the offer (when the co-producer pays: upfront, monthly or at each delivery, domain model
  D14) does not change the amount due in the period, only when it is paid (assumption A7).
- A draft period earlier than periods already calculated can still be opened later; calculating it recalculates
  every later period, so the carried balances are right again (story file, review finding B5).
