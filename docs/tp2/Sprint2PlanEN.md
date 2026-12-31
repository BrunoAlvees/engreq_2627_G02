# Sprint 2: decisions and tasks

**Sprint 2:** 14/12/2026 → 10/01/2027 · **Document status:** proposal for Sprint Planning (Bruno with Claude Code, 26/12); nothing here is decided until the group says so (section 2). Dates updated on 31/12 (Liane) for brief version 2.1
**Sources:** [TP2 brief, version 2.1 of 28/12](../briefs/engreq_tp2_2026_27.pdf), [Sprint 1 plan](Sprint1PlanEN.md), [Sprint Review 1](SprintReview1EN.md), Sprint 1 report (sections 3 and 10), [TP1 requirements](../tp1/requirements/), draft stories in [`_bmad-output/implementation-artifacts/`](../../_bmad-output/implementation-artifacts/)

**Status:** To do · In progress · Done · Blocked.

## 1. What changed since Sprint 1

| Change                                                                                                                                                                                            | Source                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Sprint 2 ends on **10/01/2027**, as in version 1.0 (version 2.0 had moved it to 03/01)                                                                                                      | Brief v2.1, 1.2                          |
| Three new user stories: US8 (basket composition per delivery), US9 (products not wanted and substitutes), US10 (visitor sees the offers of the active AMAPs of a region)                          | Brief v2, 1.3                            |
| US5 adds account aggregation with the AMAP as intermediary; US7 adds three KPIs                                                                                                                   | Brief v2, 1.3                            |
| The solution must run on a server, not on localhost                                                                                                                                               | Brief v2, 1.4                            |
| The report has ten user story sections                                                                                                                                                            | Brief v2, 1.5                            |
| The application must work for a real person from start to finish, not only the stories of the brief: how people find an AMAP, how a person in two AMAPs chooses one, notifications of the actions | Professor, Sprint 1 presentation (16/12) |

## 2. Group decisions

Take these first. An empty last column means the group has not decided yet.

| #  | Decision                             | Proposal                                                                                                                                                                                                                                                                                                                                        | What the group decided                                                                                      |
| -- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| D1 | Scrum Master of Sprint 2             | Bruno is away until 04/01, six days before the delivery. The brief allows a change (1.2). Someone available this week                                                                                                                                                                                                                           | 31/12  Bruno                                                                                                |
| D2 | Date of the Sprint Planning          | The first call the group can hold. The report states the real date and why it is late: brief v2 came out on 22/12                                                                                                                                                                                                                               | 26/12 to 31/12  in writing, in the group's WhatsApp chat                                                    |
| D3 | Owner of each story                  | Section 6                                                                                                                                                                                                                                                                                                                                       | 29/12  agreed with section 6                                                                               |
| D4 | Size of each story                   | Planning Poker at the planning; relative sizes proposed in section 3                                                                                                                                                                                                                                                                            |                                                                                                             |
| D5 | Scope                                | The ten user stories of the brief, plus accounts and joining (T7) and notifications (T8), which they need to work from start to finish. The rest of the TP1 SRS goes in the product backlog with a slice and a reason                                                                                                                           |                                                                                                             |
| D6 | How the code is written and reviewed | Each story is implemented in the order of section 4 by the hpserver agent (Claude Code) from its story file, with `bmad-code-review`, on its own branch. The owner then reviews it, tests it on the published application, decides the open points, records them in the story file and asks for the merge. The AI-usage log records each step |                                                                                                             |
| D7 | Questions for the client             | The owner of each story sends them, in a meeting or in writing. Without an answer by 28/12, the provisional assumption of the story file becomes a group decision, recorded with its date                                                                                                                                                       | 29/12  no more questions to the client; the group decides and the report states the answers as assumptions |
| D8 | One report or two                    | One report, updated, with a table of what changed since Sprint 1. Asked to the lecturer together with D5; seen, no answer by 26/12                                                                                                                                                                                                              | 31/12  one report: the Sprint 1 report, updated                                                             |
| D9 | The server                           | `fairamap.b-host.me` was down for part of 26/12 (the tunnel did not reach the server) and answers again. Someone besides Bruno must be able to restart it while he is away, or the group needs another free host                                                                                                                              |                                                                                                             |

## 3. Scope

### 3.1 Stories of Sprint 2

Each has a draft story file with its sources, what exists in `main`, questions for the client and proposed
acceptance criteria.

| Story                           | What is new                                                                                                                                                                                                                 | Source                                             | Relative size (proposal) | Draft                                                                              |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ------------------------ | ---------------------------------------------------------------------------------- |
| T7 Accounts and joining         | A person creates an account, asks to join an AMAP and is approved by its manager; a person in several AMAPs chooses one; password recovery; a farm applies to or is invited by an AMAP; a farm manages its people and roles | Professor (16/12); FR-02 to FR-08; domain model D6 | Large                    | [t7](../../_bmad-output/implementation-artifacts/t7-accounts-and-joining.md)        |
| US10 Visitor sees the offers    | Public page: active AMAPs by region, their producers and offers                                                                                                                                                             | Brief v2; FR-02                                    | Small                    | [us10](../../_bmad-output/implementation-artifacts/us10-visitor-offers.md)          |
| US8 Basket composition          | Composition per delivery date; subscribers told; past deliveries per product                                                                                                                                                | Brief v2; FR-25; domain model D4; backlog B-01     | Large                    | [us8](../../_bmad-output/implementation-artifacts/us8-basket-composition.md)        |
| US9 Preferences and substitutes | Products a co-producer prefers not to receive in a basket, and their substitutes                                                                                                                                            | Brief v2; FR-19                                    | Medium                   | [us9](../../_bmad-output/implementation-artifacts/us9-preferences-substitutions.md) |
| US5 Account aggregation         | The AMAP as intermediary: one payment per co-producer, one per producer; statements stored                                                                                                                                  | Brief v2; FR-32; backlog B-07                      | Medium                   | [us5](../../_bmad-output/implementation-artifacts/us5-account-aggregation.md)       |
| US7 New KPIs                    | Quantity and value per product; average time co-producers stay; sales per producer                                                                                                                                          | Brief v2                                           | Medium                   | [us7](../../_bmad-output/implementation-artifacts/us7-kpis-sprint2.md)              |
| T8 Notifications                | Email on the actions that concern each person; each notification stored and shown                                                                                                                                           | Professor (16/12); FR-35; backlog B-03, B-10       | Medium                   | [t8](../../_bmad-output/implementation-artifacts/t8-notifications.md)               |

### 3.2 Left from Sprint 1

| Item                                                                                                | Source                         | Proposal                                              |
| --------------------------------------------------------------------------------------------------- | ------------------------------ | ----------------------------------------------------- |
| Review of US4 and US7 by their owners                                                               | Sprint 1 report, 10.1 and 10.3 | Before their Sprint 2 changes                         |
| MVI1 items not covered by the stories above: B-02, B-04, B-05, B-06, B-08, B-09, B-11, B-19 to B-23 | Sprint 1 report, 3.2.1         | After the stories of 3.1, in the backlog's order      |
| MVI2 items (B-12 to B-18)                                                                           | Sprint 1 report, 3.2.1         | Only if the stories of 3.1 are reviewed and published |

B-01, B-03, B-07 and B-10 are covered by US8, T8, US5 and T8.

## 4. Order and dependencies

| Order | Story                           | Needs            | Needed by                                     |
| ----- | ------------------------------- | ---------------- | --------------------------------------------- |
| 1     | T7 Accounts and joining         | T6 (in `main`) | US10 ("Quero aderir"), US7 (joining date), T8 |
| 2     | US10 Visitor sees the offers    | AMAP region      | T7 (where a person without an AMAP is sent)   |
| 3     | US8 Basket composition          | US1, US3, US6    | US9, US7                                      |
| 4     | US9 Preferences and substitutes | US8              | —                                            |
| 5     | US5 Account aggregation         | US4 payments     | —                                            |
| 6     | US7 New KPIs                    | US8, T7          | —                                            |
| 7     | T8 Notifications                | All the others   | —                                            |

## 5. Dates

The deadline and reviewer of each story are only in the [team guide](Sprint2TeamGuideEN.md), section 1.

| Date       | What                                                                                                     |
| ---------- | -------------------------------------------------------------------------------------------------------- |
| 14/12/2026 | Sprint 2 starts                                                                                          |
| 16/12/2026 | Sprint 1 presentation and the professor's feedback                                                       |
| 22/12/2026 | Brief version 2.0                                                                                        |
| 26/12/2026 | Draft stories and this proposal; the question on scope and report sent to the lecturer has no answer yet |
| 26/12 – 31/12 | Sprint Planning (D2)                                                                                     |
| 28/12/2026 | Brief version 2.1: Sprint 2 ends on 10/01                                                                |
| 10/01/2027 | Sprint 2 ends; delivery                                                                                  |
|            | Sprint Review                                                                                            |

## 6. Proposed division of work

Updated on 29/12 (Leonor) to match the [team guide](Sprint2TeamGuideEN.md), which has the deadlines and reviewers.
Still a proposal: the group decides (D3).

| Member | Stories  | Other tasks                                                           | Why                                                                                                                     |
| ------ | -------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Bruno  | US5      | Domain model (new classes of every story), section 5; the server (D9) | Owner of US5 and of the domain model. Away until 04/01, so only one story                                               |
| Leonor | T7, US8  | —                                                                    | T7 is the first story and blocks three others; the basket is US1 and US3                                                |
| Jakub  | US9      | Product backlog and story map rebuilt from the TP1 SRS (section 3)    | The preferences are set from the subscription (US4); owner of section 3, the part the professor's feedback touches most |
| João  | US7      | —                                                                    | Owner of US7                                                                                                            |
| Liane  | US10, T8 | Report coordination; section 9 (use of AI)                            | US10 leads people into T7; T8 touches every other story, so it closes last                                              |

## 7. Tasks

### 7.1 Preparation

| #  | Task                                                                                        | Owner        | Status                                                 |
| -- | ------------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------ |
| P1 | Sprint Planning: decisions D1 to D9, recorded here with the date                            | Scrum Master | In progress (D4, D5, D6 and D9 open)                   |
| P2 | Replace the brief in `docs/briefs/` by the current version (2.1)                          | Leonor       | Done (29/12)                                           |
| P3 | Each owner reviews the draft of their story: questions, assumptions and acceptance criteria | Each owner   | In progress (US8 done by Leonor, 29/12)                |
| P4 | Send the questions to the client (D7)                                                       | Each owner   | Not needed (D7, 29/12): the group answers them         |
| P5 | Domain model updated with the classes of the seven stories                                  | Bruno        | To do                                                  |
| P6 | Someone besides Bruno can restart the server (D9)                                           |              | To do                                                  |

### 7.2 Report

| #   | Section                         | Change                                                                                                                                         | Owner        |
| --- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| R1  | 1 Introduction                  | Table of what changed since Sprint 1                                                                                                           |              |
| R2  | 2 Scrum process                 | Sprint 2 roles and events                                                                                                                      | Scrum Master |
| R3  | 3 Product backlog and story map | Rebuilt from the TP1 SRS: each FR marked done, MVI1, MVI2 or Backlog; the ten user stories, T7 and T8 placed in it                             | Jakub        |
| R5  | 5 Domain model                  | New classes                                                                                                                                    | Bruno        |
| R6  | 6 Processes                     | Diagrams for US8, US9, US10, joining; 6.4 with aggregation; notifications and authorisations in all. Drafts by Leonor (30/12): joining and US8 | Each owner   |
| R7  | 7 User stories                  | 7.8, 7.9, 7.10 new; 7.5 and 7.7 updated. Draft by Leonor (30/12): 7.8                                                                          | Each owner   |
| R8  | 8 Non-functional requirements   | Runs on a server; NFR-19 and NFR-20 after the US5 answer                                                                                       |              |
| R9  | 9 Use of AI                     | Sprint 2 entries, grouped by purpose, with the full log as an appendix                                                                         | Liane        |
| R10 | 10 Conclusion                   | Sprint 2 retrospective and final status                                                                                                        | Scrum Master |

### 7.3 Throughout the sprint

| #  | Task                                                                             | Owner        |
| -- | -------------------------------------------------------------------------------- | ------------ |
| C1 | Record each Daily Scrum (date, attendees, blockers)                              | Scrum Master |
| C2 | Add a line to the AI-usage log after each use                                    | Everyone     |
| C3 | Write the story's report section when the story is done (Sprint 1 retrospective) | Each owner   |
| C4 | Prepare the Sprint Review                                                        | Scrum Master |
