# 6.6 Product Catalogue Management (activity diagram draft)

**Owner:** Leonor · **Status:** draft. Authorisation depends on task T6 (authentication and roles, João); until then the producer is chosen on the screen.

Producer creates and edits the products in the catalogue (US1). **Authorised:** the farm's producer (later, people with the matching FarmRole, domain model D6). **Notifications:** none in this process.

```mermaid
flowchart TD
    subgraph P["Producer (authorised: owner of the catalogue)"]
        A([Start]) --> B[Choose what to do]
        B -->|New product| C[Fill in name, short description, photo, type]
        B -->|New simple offer| D[Choose a product, packaging amount and unit, reference price]
        B -->|New basket| E[Fill in name, description, photo, price; choose simple offers and quantities]
        B -->|Edit| F[Open a product, offer or basket and change it]
    end
    subgraph S["System"]
        C --> V1{Valid?<br/>mandatory fields,<br/>photo URL, known type}
        D --> V2{Valid?<br/>price in cents &gt; 0,<br/>quantity &gt; 0, known unit,<br/>product of this producer}
        E --> V3{Valid?<br/>at least one line,<br/>no repeated offer,<br/>offers of this producer}
        F --> V4{Item belongs to<br/>this producer<br/>and is valid?}
        V1 -->|yes| OK[Save in the producer's catalogue]
        V2 -->|yes| OK
        V3 -->|yes| OK
        V4 -->|yes| OK
        V1 -->|no| ERR[Reject: 422 with the reason]
        V2 -->|no| ERR
        V3 -->|no| ERR
        V4 -->|no, other producer| NF[Reject: 404]
        V4 -->|no, invalid| ERR
    end
    OK --> L[Catalogue shows simple and composite offers]
    ERR --> B
    NF --> B
    L --> Z([End])
```
