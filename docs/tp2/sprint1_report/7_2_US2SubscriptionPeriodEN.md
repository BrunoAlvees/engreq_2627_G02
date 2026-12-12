# 7.2 US2 – Subscription Period (report section draft)

**Owner:** Liane · **Status:** draft for the owner and the group to review. The story map and the
prioritisation rationale are **proposals**: the group decides them (plan, decisions D3 and D4).
Built with the story mapping steps of classes TP6/TP7 (frame → big picture → explore → slice).
Details and sources: [US2 story file](../../../_bmad-output/implementation-artifacts/us2-subscription-period.md).

## User Story

| | |
|---|---|
| **User story** | As an AMAP Manager I want to define a subscription period of a given length (e.g. six months), with start and end dates and the delivery dates within the period, and the producers are notified automatically that the process has started. |
| **Owner** | Liane |
| **Description** | The AMAP Manager creates the period (as a draft), sets the delivery dates inside it and then opens it. Opening the period notifies the AMAP's producers by email, so they can create their offer for that period (US3). The period and its dates are the frame for the offer (US3), the subscriptions (US4) and the deliveries (US6). |

## Story Map – proposal

### Frame (TP7, step 1)

| | |
|---|---|
| **What** | Defining an AMAP's subscription period and its delivery dates, and starting the process |
| **Who** | **AMAP Manager** (defines and opens the period) · **Producer** (is told the process has started) |
| **Why** | Today AMAPs are run with spreadsheets, online forms and WhatsApp messages, including opening orders and reminding people of delivery dates (TP1 SRS, section 1.3). A period with known dates lets each producer prepare the offer (US3) and the co-producers subscribe (US4) on the same calendar |

### Backbone, tasks and slices (TP7, steps 2 to 4)

Activities left to right in the order of the story; tasks below each activity; horizontal slices from MVP to Backlog.

| | 1. Define the period *(AMAP Manager)* | 2. Plan the deliveries *(AMAP Manager)* | 3. Start the process *(AMAP Manager)* | 4. Get the notice *(Producer)* |
|---|---|---|---|---|
| **MVP** | Create a period with start and end dates (created as draft) · see the AMAP's periods · periods of one AMAP do not overlap (Q-US2-3) | Add delivery dates inside the period · remove a date while the period is a draft | Open the period (draft → open) | Receive an email with the period and its delivery dates (active producers of the AMAP) · the manager sees which farms were not notified |
| **MVI1** | Shortcut for the length ("6 months") that fills in the end date · change the start and end while it is a draft | Change dates after the period opens, with a "date change" notice to the producers (SRS FR-35) | — | See past notifications in the app (SRS, use case FR-35) |
| **MVI2** | — | Suggest the dates from the AMAP's distribution weekday (e.g. every Tuesday; SRS FR-24) | — | Push notifications and the choice of channel (NFR-15, FR-38) |
| **Backlog** | — | Several pick-up points per date (FR-24, *Could*) · one-off changes to the distribution slot (e.g. public holidays, FR-24) | — | WhatsApp notifications (NFR-15, *Could*) |

**Exceptions and details explored (TP6, "Explore"):** end date on or before the start date · a delivery
date outside the period · the same date added twice · a period that shares days with another period of the same AMAP · an unknown AMAP · opening a period twice · a
failed email (shown to the manager; storing it, SRS use case FR-35, moves to Sprint 2, backlog B-03).

**Outcome of the MVP slice:** at the end of Sprint 1, an AMAP Manager can set up a period with its
delivery dates and the producers know they can create their offers.

## Prioritisation Rationale – proposal

- **MVP.** It is the smallest set of tasks that completes the story in the brief: a period with start
  and end dates, delivery dates inside it and the automatic notice to the producers. US3, US4 and US6
  depend on the period and its dates, so it must be ready early in the sprint. The *draft → open* step
  is in the MVP because the dates are added after the period is created: notifying at creation would
  send an email with no dates (proposal P1 in the story file; SRS cycle status). Email is the default
  channel in the SRS (NFR-15). Effort: small to medium (one resource for the period, one for its
  dates, one action to open it, one email sender).
- **MVI1.** Changing dates after opening and the length shortcut make the manager's work easier and
  are expected to happen (the SRS lists "date change" among the notifications), but a first period
  can be run without them: in Sprint 1 the dates are fixed once the period opens (proposal P5). The
  in-app history of notifications needs each notification to be stored, which moves to Sprint 2 (B-03).
- **MVI2.** Suggesting dates from the distribution weekday saves time when a period has many dates
  (e.g. 26 Tuesdays in six months). Push notifications need the PWA and the user's consent (NFR-01,
  NFR-15), which the application does not have yet; email already covers the MVP.
- **Backlog.** Items with no immediate need in the pilot AMAP or that depend on open client questions.

**Not in US2:** the subscription deadline (SRS FR-17) is not in the brief's text for US2. Whether it
enters US4 or Sprint 2 was passed to the US4 owner on 09/12 (Q-US2-6).

## Acceptance Criteria

Proposal; criteria AC1 and AC6 have automated tests (`app/backend/tests/subscriptionPeriod.test.ts`);
the others are added in the next steps.

1. **AC1** The AMAP Manager creates a subscription period for their AMAP with a start date and an end date; it starts as draft; an end date on or before the start date is refused.
2. **AC2** The AMAP Manager adds delivery dates to a draft period; a date outside the period is refused.
3. **AC3** The same delivery date cannot be added twice to the same period.
4. **AC4** When the manager opens the period, every active producer of that AMAP receives an email with the period and its delivery dates; the result of each email (sent or failed) is shown, and a failed email does not undo the opening.
5. **AC5** Only an AMAP Manager of that AMAP can create, change or open its periods (needs authentication, task T6).
6. **AC6** The periods of an AMAP, with their delivery dates and status, can be listed and seen; dates shown as dd/mm/yyyy.
7. **AC7** An open period cannot be opened again, and its delivery dates cannot be changed.

## Screenshots

To add when the screens are done (step 6 of the story file).
