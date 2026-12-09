# 6.6 Product Catalogue Management (activity diagram draft)

**Owner:** Leonor · **Status:** draft, updated 09/12 with sign-in and access rules (task T6) and the edit, delete and photo features Bruno added to US1.

The producer creates, edits and deletes the products, simple offers and baskets of the catalogue (US1).

- **Authorised:** a person signed in who works on the farm with the **CATALOGUE** permission of its FarmRole (domain model D6; rule in `access/policy.ts`). Without a session: 401; without the permission: 403 `FORBIDDEN`. A producer only reaches its own catalogue (404 for another farm's items).
- **Notifications:** none in this process.
- **Edit** is available through the API and, since 09/12, on the screen ("Editar" on each row). **Delete** asks for a second click and is refused (409) while the item is still part of a basket, a simple offer or a period offer (US3).

```mermaid
flowchart TD
    subgraph P["Producer (signed in, farm member with CATALOGUE permission)"]
        A([Start]) --> B[Open Basket and catalogue, choose what to do]
        B -->|New product| C[Fill in name, short description, photo, type, base unit]
        B -->|New simple offer| D[Choose a product, packaging type, amount and unit, reference price]
        B -->|New basket| E[Fill in name, description, photo, price; choose products and quantities]
        B -->|Edit| F[Open a product, offer or basket and change it]
        B -->|Delete| G[Choose an item and confirm with a second click]
    end
    subgraph S["System"]
        C --> V0{Signed in,<br/>CATALOGUE permission?}
        D --> V0
        E --> V0
        F --> V0
        G --> V0
        V0 -->|no| R0[Reject: 401 or 403]
        V0 -->|yes| V1{Valid?<br/>mandatory fields,<br/>photo uploaded or URL, known type,<br/>price in cents &gt; 0, quantity &gt; 0, known unit,<br/>basket: at least one line, no repeated product,<br/>products of this farm, line in the product's unit}
        V1 -->|no| ERR[Reject: 422 with the reason]
        V1 -->|yes| V2{Item belongs to this farm?}
        V2 -->|no| NF[Reject: 404]
        V2 -->|yes| V3{Delete: still used<br/>in an offer, basket<br/>or period offer?}
        V3 -->|yes| IN[Reject: 409 in use]
        V3 -->|no| OK[Save, or delete, in the farm's catalogue]
    end
    R0 --> B
    ERR --> B
    NF --> B
    IN --> B
    OK --> L[Catalogue shows the products and the simple and composite offers]
    L --> Z([End])
```
