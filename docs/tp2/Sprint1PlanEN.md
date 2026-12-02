# Sprint 1: decisions and tasks

**Sprint 1:** 23/11/2026 → 13/12/2026 · **Document status:** proposal for Sprint Planning
**Sources:** [TP2 brief](../briefs/engreq_tp2_2026_27.pdf), [TP1 defence recommendations](recommendations/RecomendacoesDefesaTP1PT.md), [SRS NFRs](../tp1/requirements/RNF_AtributosQualidadeEN.md), [report template](sprint1_report/engreq_tp2_sprint1_report_g002_draft.pdf)

The **Owner** and **Due** columns of the tasks, and the decisions, are left blank: the group fills them in at Sprint Planning.
**Status:** To do · In progress · Done · Blocked.

## 1. Group decisions

Take these first: the tasks in sections 2 and 3 depend on them.

| # | Decision | Options / notes | What the group decided | Date |
|---|---|---|---|---|
| D1 | Who is the Scrum Master in Sprint 1 | May change in Sprint 2 (brief, 1.2) | | |
| D2 | Split of the 7 user stories among members | One main owner per US; the report asks for the owner of each US (5a) | | |
| D3 | Story map and priorities (MVP / MVI1 / MVI2 / Backlog) | Story mapping technique from classes TP6/TP7; every priority must be justified | | |
| D4 | Prioritisation technique to combine with the story map | E.g. MoSCoW, RICE (class TP5) | | |
| D5 | Technologies (frontend, backend, database, notifications) | Must be freely accessible ("de livre acesso", free of charge) and the API must follow REST; justify each choice | | |
| D6 | Architecture (components of the solution) | Basis for the component diagram (defence recommendation 5) | | |
| D7 | Which SRS NFRs are in scope for Sprint 1 | E.g. NFR-22 (multi-AMAP) is a goal in the brief; NFR-12 (weak network) matches the brief's example | | |
| D8 | How to handle the people who pick the products in the field | Defence recommendation 6: actor/stakeholder in the story map or backlog | | |
| D9 | How to work on the code | Code repository/folder, branches, review of AI-generated code, use of BMAD | | |
| D10 | Daily Scrum schedule outside classes | In practical classes the lecturer must be present | | |

## 2. Questions for the client

Proposal for the group to review: these are points the brief leaves open. Before asking, remove what TP1 already answers and add each member's questions. Do not decide these alone: ask the client (AGENTS.md, rule 1) and record the answer and the date. The notification channel (US2) is not on the list because NFR-15 already defines it (email and push).

| # | Question | US | What TP1 already says | Answer (date) |
|---|---|---|---|---|
| Q1 | Is the content of a composite product (basket) fixed in the catalogue, or does it change on each delivery date? | US1, US3 | [RF04](../tp1/requirements/RF04_CalendarioEntregasEN.md) places the basket content in each delivery: suggests it changes, to confirm | |
| Q2 | Which payment methods and instalment options must exist (e.g. full, monthly, per delivery)? | US3, US4 | [RF05](../tp1/requirements/RF05_PagamentosFaturacaoEN.md) describes current practice (monthly fee, meat after weighing, mushrooms at each delivery) | |
| Q3 | What exactly is the balance carried over from previous periods (credit, debt, both)? | US5 | Nothing found | |
| Q4 | Are the amounts to pay/receive based on subscribed or on delivered quantities? | US5, US6 | Nothing found | |
| Q5 | Is there a limit to how much delivered quantities can differ from subscribed ones? Who must be informed? | US6 | FR-26 covers recording shortages, compensations and actual delivered quantities; no limit is defined | |
| Q6 | Which KPIs are mandatory in Sprint 1, beyond the two examples in the brief? | US7 | FR-43 (RF08) covers social and environmental indicators, priority Could; the US7 management KPIs are different | |
| Q7 | In US7, is the "Manager" the AMAP Manager or a platform (FAIR) manager? | US7 | Nothing found | |

## 3. Tasks

### 3.1 Preparation

| # | Task | Depends on | Owner | Due | Status |
|---|---|---|---|---|---|
| T1 | Sprint Planning: fill in this document and record the date, decisions and capacity | — | | | To do |
| T2 | Product backlog with every US: ID, title, owner, estimate, priority, dependencies | D2, D3 | | | To do |
| T3 | TP2 domain model: glossary classes with the same names, basket broken down into products, static model (recommendations 1–4) | — | | | To do |
| T4 | Component diagram | D5, D6 | | | To do |
| T5 | Set up the code project (structure, database, automated tests) | D5, D9 | | | To do |
| T6 | Authentication and roles (Producer, Co-producer, AMAP Manager), needed for the authorisations in the diagrams | T5 | | | To do |

### 3.2 User story implementation

Suggested order from the dependencies: US1 and US2 → US3 → US4 → US5 and US6 → US7.
Definition of done (AGENTS.md): every acceptance criterion has at least one automated test and all tests pass; REST API; story file updated.

| # | User story | Depends on | Owner | Due | Status |
|---|---|---|---|---|---|
| US1 | Product catalogue (simple and composite products) | T3, T5 | | | To do |
| US2 | Subscription period, delivery dates and automatic notification of producers | T3, T5 | | | To do |
| US3 | Producer offer: dates, catalogue products, payment methods and instalments | US1, US2, Q2 | | | To do |
| US4 | Co-producer subscription: products, quantities per date, payment | US3 | | | To do |
| US5 | Calculation of amounts to pay and receive, with balances from previous periods | US4, Q3, Q4 | | | To do |
| US6 | Delivery registration with changed quantities | US4, Q5 | | | To do |
| US7 | Management KPIs | US5, US6, Q6 | | | To do |

### 3.3 Report

Shared Word file; PDF in `docs/tp2/sprint1_report/`.

| # | Section | Depends on | Owner | Due | Status |
|---|---|---|---|---|---|
| R1 | 1 Introduction | — | Liane Duarte | | Done (draft) |
| R2 | 2 Scrum process: roles and events (planning, dailies, client, lecturer validations, review) | D1, T1 | | | To do |
| R3 | 3 Story map, product backlog and prioritisation technique | D3, D4, T2 | | | To do |
| R4 | 4 Component diagram and technology table | D5, T4 | | | To do |
| R5 | 5 Domain model | T3 | | | To do |
| R6 | 6 Activity diagrams (6.1 to 6.7), with authorisations and notifications | Matching US | | | To do |
| R7 | 7 One section per US: US text, owner, story map, prioritisation rationale, acceptance criteria, screenshots | D2, D3, US1–US7 | Producer US - Jakub Piwko ; Co-producer US and AMAP Manager US - Joao Mata| | To do |
| R8 | 8 Non-functional requirements and how they were addressed | D7, implementation | | | To do |
| R9 | 9 Use of AI (from [ai-usage-log.md](ai-usage-log.md)) | — | | | To do |
| R10 | 10 Conclusion: retrospective, final status of each US, Sprint 2 plan | Sprint Review | | | To do |
| R11 | 11 Appendices: full prompts, Daily Scrum logs, endpoint list | — | | | To do |
| R12 | Delete every "[Guidance – delete before submission]" note and export the final PDF | R1–R11 | | | To do |

### 3.4 Throughout the sprint

| # | Task | Owner | Status |
|---|---|---|---|
| C1 | Record each Daily Scrum (date, attendees, blockers) for the appendices | Scrum Master | To do |
| C2 | Record every use of AI in [ai-usage-log.md](ai-usage-log.md) | Everyone | In progress |
| C3 | Show models and requirements to the lecturer in class and record the feedback (recommendation 7) | | To do |
| C4 | Prepare the Sprint Review presentation for the PO and the client | | To do |

## 4. Dates

| Date | What |
|---|---|
| 23/11/2026 | Sprint 1 starts |
| | Sprint Planning |
| | Client meeting (questions Q1–Q7) |
| | Sprint Review |
| 13/12/2026 | Sprint 1 ends |
| 14/12/2026 | Sprint 2 starts |
