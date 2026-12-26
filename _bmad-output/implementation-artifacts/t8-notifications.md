# T8: notifications of the actions that concern each person

**Owner:** to assign at Sprint 2 planning · **Sprint:** 2 · **Due:** 03/01/2027
**Status:** draft (Bruno with Claude Code, 26/12). Acceptance criteria are **proposals**; no code yet.
**Continues:** the email of US2 (opening of a period), the only notification in `main`.

This is not a user story of the brief. It gathers the notifications that the brief's stories and the TP1 SRS ask for,
so that they are built once and listed in one place.

## Why it is needed

| Source | What it says |
|---|---|
| Professor, Sprint 1 presentation (16/12), as reported by Bruno | Several actions send no notification; the application looked incomplete there |
| Brief, report item 3 | The process diagrams must include "autorizações e notificações" |
| Brief v2, US2 | The producers are notified automatically when a period starts |
| Brief v2, US8 | "A notificação adequada aos coprodutores antes das entregas" |
| TP1 FR-35 (Must) | A reminder before each delivery with what the co-producer will collect; also: cycle opening, new offers, basket contents, date changes, missing items, uncollected basket, new payment request |
| TP1 FR-38 (Should), NFR-15 | Email is the default channel; push and WhatsApp are optional |
| Sprint 1 backlog, B-02, B-03, B-10, B-13 | Date changes told to the farms; each notification stored and shown; co-producers told what changed in a delivery; push and choice of channel |

## What exists today

One email: when the manager opens a period, the farms that supply the AMAP are told (US2). It is not stored: nobody can
see afterwards what was sent or whether it failed. No other action notifies anyone.

## Events proposed, by the story they belong to

| # | Event | Who is told | Story | Source | Slice |
|---|---|---|---|---|---|
| N1 | A period is opened | The AMAP's farms | US2 | Brief US2 | Done |
| N2 | A period is opened and has offers to subscribe | The AMAP's co-producers | US2, US3 | FR-35 (cycle opening, new offers) | MVP |
| N3 | A subscription is made, changed or cancelled | That co-producer; the farm | US4 | FR-18 (confirmation) | MVP |
| N4 | A payment is recorded | That co-producer | US4 | FR-33 | MVP |
| N5 | The amounts of a period are calculated | Each co-producer and farm, with their own amount | US5 | FR-31 (payment request) | MVP |
| N6 | The composition of a basket delivery is published | Its subscribers | US8 | Brief US8; FR-25; FR-35 | MVP |
| N7 | A delivery is recorded with quantities different from the subscribed ones | That co-producer | US6 | FR-35 (missing items); B-10 | MVP |
| N8 | A joining request is made | The AMAP's managers | T7 | FR-03 | MVP |
| N9 | A joining request is approved or rejected | That person | T7 | FR-03 | MVP |
| N10 | A password link is asked for | That person | T7 | T7 AC9 | MVP |
| N11 | Reminder before a delivery | The co-producers with a delivery that day | US6, US8 | FR-35 | MVI1 |
| N12 | The dates of an open period change | The farms and the subscribers | US2 | FR-35; B-02 | MVI1 |
| N13 | A payment is late | That co-producer; the managers | US5 | FR-33; B-16 | MVI2 |

## Questions for the client, with the assumption used if there is no answer

| # | Question | Provisional assumption (group decision, to record in the report) |
|---|---|---|
| Q-T8-1 | Which of the events above must notify someone, and are any missing? | The MVP rows above |
| Q-T8-2 | Which channel? | Email only (NFR-15 default); push and WhatsApp stay in the backlog (B-13) |
| Q-T8-3 | Must a person also see their notifications inside the application? | Yes, a list per person with date and text (B-03) |
| Q-T8-4 | Can a person turn notifications off? | Not in Sprint 2 (FR-38 is Should) |
| Q-T8-5 | How long before a delivery is the reminder sent? | Out of the MVP (N11); the published composition (N6) is the notice before the delivery |

## Proposed acceptance criteria

| # | Criterion | Source |
|---|---|---|
| AC1 | Each MVP event above sends an email to the people in its row, in Portuguese | FR-35; NFR-13; NFR-15 |
| AC2 | Each notification is stored with its event, recipient, date and result (sent or failed) | FR-35 (a failed channel is recorded); B-03 |
| AC3 | A notification that fails does not undo the action that caused it | US2 (decision of 07/12); FR-35 |
| AC4 | A person sees the list of their own notifications in the application, newest first | B-03; Q-T8-3 |
| AC5 | A notification is sent only to the people it concerns, and a person sees only their own | NFR-04 |
| AC6 | A manager sees the notifications sent for their AMAP and which failed | B-03 |

## Impact to agree with the group

- **Domain model:** a stored `Notification` (event, recipient, date, result). Bruno.
- **Each story's owner** adds the call for the events of their story; the sending and storing are built once.
- **Email limit:** Resend's free plan sends 100 emails a day (`infra/deploy/README.md`). One email per person per event
  may reach it in a demo with many subscribers.
- **Report:** every activity diagram of section 6 gains its notifications; section 8 for NFR-15.
