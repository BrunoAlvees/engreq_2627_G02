# Sprint 1: decisions and tasks

**Sprint 1:** 23/11/2026 → 13/12/2026 · **Document status:** proposal for Sprint Planning
**Sources:** [TP2 brief](../briefs/engreq_tp2_2026_27.pdf), [TP1 defence recommendations](recommendations/RecomendacoesDefesaTP1PT.md), [SRS NFRs](../tp1/requirements/RNF_AtributosQualidadeEN.md), [report template](sprint1_report/engreq_tp2_sprint1_report_g002_draft.pdf)

Task owners follow the division accepted on 02/12 (D2, section 5); due dates are still a proposal.
**Status:** To do · In progress · Done · Blocked.

## 1. Group decisions

Take these first: the tasks in sections 2 and 3 depend on them.

| #   | Decision                                                    | Options / notes                                                                                                 | What the group decided                                                                                                                             | Date  |
| --- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| D1  | Who is the Scrum Master in Sprint 1                         | May change in Sprint 2 (brief, 1.2)                                                                             | Bruno                                                                                                                                              | 02/12 |
| D2  | Split of the 7 user stories among members                   | One main owner per US; the report asks for the owner of each US (5a)                                            | US1 and US3 Leonor · US2 Liane · US4 Jakub · US5 Bruno · US6 and US7 João (proposal in section 5 accepted)                                    | 02/12 |
| D3  | Story map and priorities (MVP / MVI1 / MVI2 / Backlog)      | Story mapping technique from classes TP6/TP7; every priority must be justified                                  |                                                                                                                                                    |       |
| D4  | Prioritisation technique to combine with the story map      | E.g. MoSCoW, RICE (class TP5)                                                                                   | MoSCoW (Must / Should / Could / Won't), as in TP1                                                                                                  | 05/12 |
| D5  | Technologies (frontend, backend, database, notifications)   | Must be freely accessible ("de livre acesso", free of charge) and the API must follow REST; justify each choice | TypeScript · Node + Express (REST API) · React + Vite · PostgreSQL + Prisma · Vitest + Supertest; rationale in [TechStackEN.md](TechStackEN.md) | 02/12 |
| D6  | Architecture (components of the solution)                   | Basis for the component diagram (defence recommendation 5)                                                      |                                                                                                                                                    |       |
| D7  | Which SRS NFRs are in scope for Sprint 1                    | E.g. NFR-22 (multi-AMAP) is a goal in the brief; NFR-12 (weak network) matches the brief's example              |                                                                                                                                                    |       |
| D8  | How to handle the people who pick the products in the field | Defence recommendation 6: actor/stakeholder in the story map or backlog                                         |                                                                                                                                                    |       |
| D9  | How to work on the code                                     | Code repository/folder, branches, review of AI-generated code, use of BMAD                                      | Code in `app/`; one branch per US, merged into `main` only after another member reviews it (`bmad-code-review`)                              | 02/12 |
| D10 | Daily Scrum schedule outside classes                        | In practical classes the lecturer must be present                                                               |                                                                                                                                                    |       |

## 2. Questions for the client

Proposal for the group to review: these are points the brief leaves open. Before asking, remove what TP1 already answers and add each member's questions. Do not decide these alone: ask the client (AGENTS.md, rule 1) and record the answer and the date. The notification channel (US2) is not on the list because NFR-15 already defines it (email and push).

| #  | Question                                                                                                        | US       | What TP1 already says                                                                                                                              | Answer (date)                                                                                                                                                                                                                                                                                                                                                                           |
| -- | --------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1 | Is the content of a composite product (basket) fixed in the catalogue, or does it change on each delivery date? | US1, US3 | [RF04](../tp1/requirements/RF04_CalendarioEntregasEN.md) places the basket content in each delivery: suggests it changes, to confirm                | **Answered** (professor, 02/12): it changes; one BasketComposition per delivery date (domain model D4)                                                                                                                                                                                                                                                                            |
| Q2 | Which payment methods and instalment options must exist (e.g. full, monthly, per delivery)?                     | US3, US4 | [RF05](../tp1/requirements/RF05_PagamentosFaturacaoEN.md) describes current practice (monthly fee, meat after weighing, mushrooms at each delivery) | **Answered by the brief** (05/12): each producer defines its own payment options, full or in instalments (US3); the co-producer picks one of them (US4). No fixed list                                                                                                                                                                                                            |
| Q3 | What exactly is the balance carried over from previous periods (credit, debt, both)?                            | US5      | Nothing found                                                                                                                                      | **Decided by the group** (08/12, no further client meeting): co-producers share the production risk (AMAP principle), so differences between delivered (US6) and subscribed quantities do not change the amounts; the producer compensates in kind later (FR-26). The balance comes from payments: subscribed value minus payments made (US5 brief), carried to the next period |
| Q4 | Are the amounts to pay/receive based on subscribed or on delivered quantities?                                  | US5, US6 | Nothing found                                                                                                                                      | **Answered by the brief** (05/12): "tendo em conta as subscrições realizadas e os pagamentos realizados" (US5): subscribed quantities and payments made                                                                                                                                                                                                                         |
| Q5 | Is there a limit to how much delivered quantities can differ from subscribed ones? Who must be informed?        | US6      | FR-26 covers recording shortages, compensations and actual delivered quantities; no limit is defined                                               | **Answered by the brief** (05/12): changes may be "positivas e negativas" (US6); no limit is set                                                                                                                                                                                                                                                                                  |
| Q6 | Which KPIs are mandatory in Sprint 1, beyond the two examples in the brief?                                     | US7      | FR-43 (RF08) covers social and environmental indicators, priority Could; the US7 management KPIs are different                                     | **Answered by the brief** (05/12) and **decided** (08/12): the two examples in US7, with the formulas in section 2.1; producer KPIs go to Sprint 2 / backlog (section 2.1)                                                                                                                                                                                        |
| Q7 | In US7, is the "Manager" the AMAP Manager or a platform (FAIR) manager?                                         | US7      | Nothing found                                                                                                                                      | **Decided by the group** (05/12): the AMAP Manager, as in the other US                                                                                                                                                                                                                                                                                                            |

### 2.1 KPIs (decided 08/12)

There will be no further client meeting: the group decides from the brief and TP1. **Price** of an offer
everywhere (US5, US7) = the catalogue **reference price** of the SimpleOffer or Basket (US1), as US3 uses it.
Subscribed value of a SubscriptionLine = subscribed quantity × reference price; delivered value = delivered
quantity × reference price.

| # | KPI | Formula | Who sees it | When |
|---|---|---|---|---|
| K1 | Value delivered per producer, per delivery and per period | Σ delivered value of the SubscriptionLines of that producer's PeriodOffer, grouped by DeliveryDate and summed over the SubscriptionPeriod | AMAP Manager | Sprint 1, US7 (Must) |
| K2 | Average value subscribed per co-producer, per delivery and per period | Σ subscribed value on that DeliveryDate (or period) ÷ number of distinct CoProducers with a SubscriptionLine on it | AMAP Manager | Sprint 1, US7 (Must) |
| K3 | Quantity to harvest per product and delivery date | Σ subscribed quantity × product quantity in the offer (SimpleOffer packaging, or BasketLine for baskets), grouped by Product and DeliveryDate | Producer | Sprint 2, new US "As a Producer I want to see what to harvest…" (Must) |
| K4 | Delivery fulfilment rate per product | Σ delivered quantity ÷ Σ subscribed quantity, per producer and Product | Producer, AMAP Manager | Sprint 2 (Should) |
| K5 | Expected vs received revenue per period | Σ subscribed value vs Σ Payments received (US5) for the producer's PeriodOffer | Producer | Backlog (Could) |
| K6 | Share of each product family in the subscribed value | Σ subscribed value per ProductFamily ÷ Σ subscribed value | Producer, AMAP Manager | Backlog (Could) |

## 3. Tasks

### 3.1 Preparation

| #  | Task                                                                                                                          | Depends on | Owner        | Due   | Status                                                             |
| -- | ----------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------ | ----- | ------------------------------------------------------------------ |
| T1 | Sprint Planning: fill in this document and record the date, decisions and capacity                                            | —         | Scrum Master | 02/12 | In progress (D1, D2, D5, D9 decided; D3, D4, D6, D7, D8, D10 open) |
| T2 | Product backlog with every US: ID, title, owner, estimate, priority, dependencies                                             | D2, D3     | Jakub        | 06/12 | To do                                                              |
| T3 | TP2 domain model: glossary classes with the same names, basket broken down into products, static model (recommendations 1–4) | —         | Bruno        | 05/12 | Done (validated with the lecturer on 02/12)                        |
| T4 | Component diagram                                                                                                             | D5, D6     | Liane        | 08/12 | To do                                                              |
| T5 | Set up the code project (structure, database, automated tests)                                                                | D5, D9     | Bruno        | 05/12 | Done (03/12, [app/](../../app/README.md))                           |
| T6 | Authentication and roles (Producer, Co-producer, AMAP Manager), needed for the authorisations in the diagrams                 | T5         | Liane        | 06/12 | To do (moved from João on 09/12) |

### 3.2 User story implementation

Suggested order from the dependencies: US1 and US2 → US3 → US4 → US5 and US6 → US7.
Definition of done (AGENTS.md): every acceptance criterion has at least one automated test and all tests pass; REST API; story file updated.

| #   | User story                                                                     | Depends on   | Owner  | Due   | Status |
| --- | ------------------------------------------------------------------------------ | ------------ | ------ | ----- | ------ |
| US1 | Product catalogue (simple and composite products)                              | T3, T5       | Leonor | 07/12 | To do  |
| US2 | Subscription period, delivery dates and automatic notification of producers    | T3, T5       | Liane  | 07/12 | To do  |
| US3 | Producer offer: dates, catalogue products, payment methods and instalments     | US1, US2, Q2 | Leonor | 09/12 | To do  |
| US4 | Co-producer subscription: products, quantities per date, payment               | US3          | Jakub  | 10/12 | To do  |
| US5 | Calculation of amounts to pay and receive, with balances from previous periods | US4, Q3, Q4  | Bruno  | 11/12 | To do  |
| US6 | Delivery registration with changed quantities                                  | US4, Q5      | João  | 11/12 | To do  |
| US7 | Management KPIs                                                                | US5, US6, Q6 | João  | 12/12 | To do  |

### 3.3 Report

Shared Word file; PDF in `docs/tp2/sprint1_report/`.

| #   | Section                                                                                                      | Depends on             | Owner                                                                                            | Due   | Status                                                         |
| --- | ------------------------------------------------------------------------------------------------------------ | ---------------------- | ------------------------------------------------------------------------------------------------ | ----- | -------------------------------------------------------------- |
| R1  | 1 Introduction                                                                                               | —                     | Liane                                                                                            |       | Done (draft)                                                   |
| R2  | 2 Scrum process: roles and events (planning, dailies, client, lecturer validations, review)                  | D1, T1                 | Scrum Master                                                                                     | 12/12 | To do                                                          |
| R3  | 3 Story map, product backlog and prioritisation technique                                                    | D3, D4, T2             | Jakub                                                                                            | 08/12 | To do                                                          |
| R4  | 4 Component diagram and technology table                                                                     | D5, T4                 | Liane                                                                                            | 08/12 | To do                                                          |
| R5  | 5 Domain model                                                                                               | T3                     | Bruno                                                                                            | 07/12 | In progress ([draft](diagrams/domainModel/DomainModelTP2EN.md)) |
| R6  | 6 Activity diagrams (6.1 to 6.7), with authorisations and notifications                                      | Matching US            | Owner of each US (6.1 Liane, 6.2 Leonor, 6.3 Jakub, 6.4 Bruno, 6.5 João, 6.6 Leonor, 6.7 João) | 12/12 | To do                                                          |
| R7  | 7 One section per US: US text, owner, story map, prioritisation rationale, acceptance criteria, screenshots  | D2, D3, US1–US7       | Owner of each US                                                                                 | 12/12 | To do                                                          |
| R8  | 8 Non-functional requirements and how they were addressed                                                    | D7, R4, implementation | Jakub (asks each US owner)                                                                       | 12/12 | To do                                                          |
| R9  | 9 Use of AI (from [ai-usage-log.md](ai-usage-log.md))                                                         | —                     | Liane                                                                                            | 12/12 | To do                                                          |
| R10 | 10 Conclusion: retrospective, final status of each US, Sprint 2 plan                                         | Sprint Review          | Scrum Master                                                                                     | 13/12 | To do                                                          |
| R11 | 11 Appendices: Daily Scrum logs and endpoint list (endpoint list back with the Scrum Master on 09/12)         | —                     | Scrum Master                                                                                     | 13/12 | To do                                                          |
| R12 | Delete every "[Guidance – delete before submission]" note and export the final PDF                          | R1–R11                | Liane                                                                                            | 13/12 | To do                                                          |

### 3.4 Throughout the sprint

| #  | Task                                                                                             | Owner                                                                                                                       | Status      |
| -- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- | ----------- |
| C1 | Record each Daily Scrum (date, attendees, blockers) for the appendices                           | Scrum Master                                                                                                                | To do       |
| C2 | Record every use of AI in [ai-usage-log.md](ai-usage-log.md)                                      | Everyone                                                                                                                    | In progress |
| C3 | Show models and requirements to the lecturer in class and record the feedback (recommendation 7) | Everyone                                                                                                                    | To do       |
| C4 | Prepare the Sprint Review presentation for the PO and the client                                 | Liane builds the slides with input from everyone; the Scrum Master leads the review (proposed 07/12, to confirm with Bruno) | To do       |

## 4. Dates

| Date       | What                              |
| ---------- | --------------------------------- |
| 23/11/2026 | Sprint 1 starts                   |
| 02/12/2026 | Sprint Planning (in class)        |
|            | Client meeting (questions Q1–Q7) |
|            | Sprint Review                     |
| 13/12/2026 | Sprint 1 ends                     |
| 14/12/2026 | Sprint 2 starts                   |

## 5. Proposed division of work

Liane's proposal, accepted at Sprint Planning on 02/12 (D2). It builds on what each member did in TP1 ([SRS work split](../tp1/srs/SRSWorkSplitEN.md)). With 7 US and 5 people, two people take two US; Liane takes one because she coordinates the report.

| Member | User stories | Other tasks                                                                                                                                     | Why                                                                                                                                                                                                                                                                                                                                                                              |
| ------ | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bruno  | US5          | Domain model (T3) and section 5, code project (T5)                                                                                              | Wrote the requirements and the domain model in TP1 and installed BMAD; US5 (calculation with balances) is the most technical. T3 and T5 block everyone; section 5 is already drafted with the model                                                                                                                                                                              |
| João  | US6, US7     | —                                                                                                                                              | Wrote use cases RF05–RF08, the reports and the data model in TP1; US6 and US7 start late. T6 moved to Liane on 09/12 so he can focus on two US                                                                                                                                                                                         |
| Leonor | US1, US3     | —                                                                                                                                              | Wrote the SRS interfaces (section 6); catalogue and offer follow each other and are the most UI-heavy screens                                                                                                                                                                                                                                                                    |
| Jakub  | US4          | Product backlog and story map (T2, section 3), NFRs (section 8)                                                                                 | Wrote the backlog and the glossary in TP1, and collected everyone's hours for SRS 10.3; section 8 needs input from every US owner                                                                                                                                                                                                                                                |
| Liane  | US2          | Authentication and roles (T6), report coordination (R12), component diagram and technologies (T4, section 4), AI (R9), Sprint Review slides (C4) | Built the report structure, the introduction and this plan; US2 is done early and blocks no one; the component diagram is ready by 08/12 so section 8 can refer to it. C4 (slides) moved from the Scrum Master on 07/12, proposal to confirm with Bruno: he has the heaviest load (US5, T3, T5, Scrum Master), and it fits with coordinating the report. On 09/12 R11 (endpoint list) went back to the Scrum Master and T6 moved from João to Liane, agreed with both |

The Scrum Master (D1: Bruno, decided in class on 02/12) keeps the Daily Scrum log, section 2, the conclusion and leads the Sprint Review. Due dates are proposed so that each US is ready before the ones that depend on it.
