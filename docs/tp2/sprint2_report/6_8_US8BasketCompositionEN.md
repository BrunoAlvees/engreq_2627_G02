# 6.8 Basket composition (activity diagram)

**Owner:** Leonor · **Status:** draft, to be reviewed.
Details: [US8 story file](../../../_bmad-output/implementation-artifacts/us8-basket-composition.md).

A co-producer subscribes to a generic basket, but what it holds may change on each delivery. Before a delivery the
producer defines the composition of that date and publishes it (US8).

- **Authorised:** the people of the farm with the **OFFER** permission define, publish and restore compositions of
  their own farm's baskets. A co-producer reads only the published compositions of their own subscriptions.
- **Notifications:** on publication, each co-producer subscribed to the basket on that date is emailed the list of
  products and how many baskets they have (N6).
- **Precondition:** the period is open (US2), the basket is in the farm's offer (US3) and the date is not yet
  delivered.

A date for which the producer defined nothing uses the basket's composition from the catalogue (US1).

```mermaid
flowchart TD
    subgraph F["Producer (authorised: farm people with OFFER)"]
        A([Start]) --> B[Open 'Composição dos cabazes']
        B --> C{Change this date?}
        C -->|yes| D[Choose products of the farm and quantities]
        C -->|back to the usual one| R[Restore the catalogue composition and confirm]
        C -->|no| P[Publish the composition of the date]
    end
    subgraph SY["System"]
        D --> V{Allowed, period open,<br/>date not delivered,<br/>valid products and quantities?}
        R --> V
        V -->|no| E[Reject: 403, 409 or 422 with the reason]
        V -->|yes| S[Save as a draft;<br/>co-producers still see the last published list]
        S --> P
        P --> V2{Date not delivered?}
        V2 -->|no| E2[Reject: 409]
        V2 -->|yes| PB[Keep the published list]
        PB --> N[Email each subscriber of that date]
    end
    N --> CP[Co-producer sees the composition<br/>in 'As minhas subscrições']
    CP --> Z([End])
```

The composition can change until the delivery; publishing again informs the subscribers again. It never changes the
price of the basket. Producers also see, per product, what is subscribed on the dates still to deliver and what was
delivered on past dates, which they can add up over several periods.
