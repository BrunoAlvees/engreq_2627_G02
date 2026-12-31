# Sprint 2: how we work, who does what, by when

**Read this before changing anything, whether you are a person or an AI agent.** [AGENTS.md](../../AGENTS.md) still applies; this page adds what Sprint 2 needs.

**Sprint 2 ends on 10/01/2027** ([brief, version 2.1](../briefs/engreq_tp2_2026_27.pdf)). Written on 28/12/2026, dates updated on 29/12 (Leonor). The division in section 1 is a **proposal until the group confirms it**; record the confirmation here with its date. **Confirmed on 29/12 (group chat):** Liane and João. Jakub and Bruno still to confirm.

## 1. Owners and deadlines

A story is **done** only when section 5 is fully ticked by its deadline.

| Deadline | Story | Owner | Reviewer | Why this date |
|---|---|---|---|---|
| **02/01** | T7 Accounts and joining (includes farm applications, FR-08) | Leonor | Liane | US10, US7 and T8 depend on it |
| **03/01** | US8 Basket composition per delivery | Leonor | Jakub | US9 and US7 depend on it |
| **03/01** | US10 Visitor sees the offers | Liane | João | Leads people into T7 |
| **05/01** | US9 Preferences and substitutes | Jakub | Liane | Needs US8 |
| **05/01** | US5 Account aggregation | Bruno | Jakub | Bruno is back on 04/01 |
| **06/01** | US7 New KPIs | João | Jakub | Needs US8 and T7 |
| **07/01** | T8 Notifications, and everything merged into `main` | Liane | João | Touches every other story, so it closes last |
| **08/01** | Report closed, everything checked on the server | Everyone (Liane coordinates) | | The server only deploys `main` |
| **10/01** | Delivery (confirm the report date with the lecturer) | Scrum Master | | |

Other tasks: product backlog and story map, Jakub; domain model, Bruno (someone must take it while Bruno is away); Scrum events and dailies, Scrum Master.

## 2. Where the code is

- The code of the Sprint 2 stories already exists and is integrated. **Do not write it again.** Your job is to review it, test it as a real person, fix it, decide the open points and write your report section.
- Start from the branch `develop`, the group's shared branch (created on 31/12 from `integracao-leonor`, which is no longer used). Make your own branch from it: `us9-review`, `t8-review`, and so on. When your story is reviewed, merge it into `develop`.
- `main` is what the server publishes: `develop` goes into `main` only when the group agrees.
- Read your story file in `_bmad-output/implementation-artifacts/` first: acceptance criteria, assumptions and open questions.
- There is a new database migration: run `npx prisma migrate deploy` in `app/backend` after pulling.

## 3. Our way: the stories must connect

The lecturer's feedback was that stories existed but did not link to each other. For every story, check the **whole path of a person**, not only your screen:

1. **Reachable.** The screen is in the menu of the roles that use it, and nobody else sees it.
2. **On the home screen.** If something waits for someone, `app/frontend/src/home/todos.ts` lists it with a button to where it is done.
3. **Announced.** If another person has to know, they get a notification with a link to the right screen (`app/backend/src/notifications/notificationEvents.ts`).
4. **Explained.** If an action is blocked, the screen says why and where to go. No silent dead ends.
5. **Before and after.** Say what had to happen before (which story) and what the person can do next, with a link.
6. **Accepted first.** A person joins an AMAP, or a farm supplies it, only after the management accepts.

## 4. Rules for the code and the screens

- Never invent requirements. If the brief, the domain model and the TP1 SRS do not answer, **stop and ask the group**.
- Domain model and glossary names. Domain types, not `string`.
- One story at a time. Do not edit or delete another member's work without telling them.
- Every access change needs a rule in `app/backend/src/access/policy.ts`.
- Screens use the components in `app/frontend/src/ui/` and the colours in `app/frontend/src/index.css`. No new colours, fonts or button styles. No decorative slogans, icons or shadows.
- Every text in Portuguese (default) and English. Code, comments and documents in English. Dates dd/mm/yyyy, money "32,00 €".
- Check every screen on a computer and on a phone (390 px).
- Commit messages describe the change only. AI use goes in [ai-usage-log.md](ai-usage-log.md), one line per use.
- No passwords, keys or real personal data in the repository. Never push to `main` without review.

## 5. Done means

- [ ] Every acceptance criterion has an automated test; `npm test` and `npm run build` pass in `app/`.
- [ ] Tested by hand from start to finish with test accounts, including a refusal and an error.
- [ ] The six points of section 3 checked.
- [ ] Open points decided and written in the story file, with the date.
- [ ] Story file updated (status, files changed) and report section written.
- [ ] Reviewed by the reviewer in section 1.

## 6. Decided and still to be agreed by the group

**Decided** (the report states these as assumptions, because the client is not asked again):

| Point | Decision |
|---|---|
| Questions for the client | None are sent any more; the group answers them (Liane and Leonor, 29/12) |
| A farm cannot deliver | The co-producers share the risk: the amount does not change and the farm compensates in products later (group, 08/12; Sprint 1 plan, Q3) |
| `FarmApplication` is a new class | It goes into the domain model (Bruno, 28/12); not added yet |
| Scrum Master of Sprint 2 | Bruno (31/12) |
| Report | One report: the Sprint 1 report, updated (31/12) |

**Still to be agreed:**

| Point | Today in the code |
|---|---|
| Must a person be a member of the AMAP before applying with a farm? TP1 does not ask for it | Yes |
| The new look departs from the TP1 mockups | Applied |
| Who pays whom: the co-producer pays the farm (Pagamentos) or the AMAP (Contas)? The brief (US5) asks that payment through the AMAP is possible; João and Leonor (29/12): to the AMAP, with direct payment to the farm as the exception; the others still to confirm | Both screens exist and contradict each other |
| US8 asks for KPIs useful to the producer and the manager: is what the producer sees today enough? | Indicadores is for managers only; a producer sees the quantities delivered, for planning |
| A co-producer leaves in the middle of a period: what happens to what they subscribed and owe? | A manager records the leaving date; the person can no longer see or pay their subscriptions (T7, open decision 2) |
| What does it mean to conclude a period? | Periods are only draft or open; nothing closes them |
| Farm applications: documents, farm visit and waiting list (FR-08) | Not built |

## Prompt to give your AI

```text
Read AGENTS.md and docs/tp2/Sprint2TeamGuideEN.md. I am <name> and I own <story>. Check my story against sections 3, 4 and 5 of the guide, tell me what is missing before changing anything, and ask me whatever the requirements do not answer.
```
