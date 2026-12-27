# T8: notifications of the actions that concern each person

**Owner:** to assign at Sprint 2 planning · **Sprint:** 2 · **Due:** 03/01/2027
**Status:** review (implemented by the hpserver agent, 27/12; not reviewed yet by the owner). Drafted by Bruno with Claude Code, 26/12; the acceptance criteria are still **proposals** to confirm with the client.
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

## Implementation (hpserver agent, Claude Code, 27/12)

Branch `t8-notifications`, from `us7-kpis-sprint2` (which already has US8 and T7), with `git merge --no-edit` of
`us10-visitor-offers`, `us9-preferences-substitutions` and `us5-account-aggregation` (plan section 4: T8 needs all the
others). The merge conflicts were only in the wiring (`app.ts`, `server.ts`, `access/policy.ts`, `schema.prisma`) and in
`docs/tp2/ai-usage-log.md`; both sides were kept. One merge fix: the US9 tests set up the farm-AMAP links with
`activeSupply` (T7, FR-08), as the US8 tests already do on the US7 branch.

### How it works

- **One sender for every story: `Notifier`** (`src/domain/notifier.ts`). It implements the `EmailSender` every story
  already used, sends through the real sender (SMTP/Resend in production, the console in development and tests) and
  stores one `Notification` per address with its result (AC2). A failed send is stored and thrown again, so US2 and US8,
  which report results in their answer, behave as before. Storing never fails the action (AC3).
- **The events: `NotificationEvents`** (`src/notifications/notificationEvents.ts`). The routes call one method *after*
  the action is done (N2 to N9); each sends one email per address of the people in the event's row, in Portuguese
  (AC1), and never throws (`notifyQuietly` and a `quietly` wrapper around the lookups: AC3). Only the people of the row
  are told (AC5). N1 (US2), N6 (US8) and N10 (T7) were already sent by their stories: they now carry their event and AMAP.
- **Someone with no address** (a farm with no contact email and no people): stored as FAILED, `NO_EMAIL_ADDRESS`, with
  the farm's name as recipient (`EmailSender.unreachable`, optional; only the Notifier stores it).
- **Password links are not stored**: the stored copy of N10 and of the T7 invitation has `[link]` instead of the link
  (code review: the token is otherwise kept only as a SHA-256).
- **REST**: `GET /api/me/notifications` (AC4, AC5: those sent to the caller's email, newest first; any signed-in person)
  and `GET /api/amaps/:amapId/notifications` (AC6: every notification of the AMAP with its result; its managers only,
  rule in `access/policy.ts`).
- **Screen** `/notifications` ("Notificações" in every role's menu, PT/EN): the person's list with date, type, subject
  and result, each opening the email's text; a manager also sees the card of the AMAP in use with the failed count.

### Events built (table above)

| # | Where it is sent | Recipients |
|---|---|---|
| N1 | US2 opening (unchanged; now stored, and a farm with no address is stored as failed) | The AMAP's active farms: contact email and people |
| N2 | `POST /producers/:id/period-offers` | The AMAP's current co-producers (not those who left, T7) |
| N3 | `POST /subscription-periods/:id/subscriptions`, `PUT` / `DELETE /subscriptions/:id` | That co-producer; the farm (contact and people) |
| N4 | Manager records a payment; Stripe confirmation (new payment, or a Multibanco reference now paid) | That co-producer |
| N5 | `POST /subscription-periods/:id/account-statements` | Each co-producer and farm with a statement, with their own amounts (not the AMAP's own statement) |
| N6 | US8 publication (unchanged; now stored) | The basket's subscribers on that date |
| N7 | `PUT .../deliveries/:deliveryDateId` | Each co-producer with a line delivered differently from subscribed; told again only when a line changes (also when corrected back) |
| N8 | `POST /amaps/:id/joining-requests` | The AMAP's managers |
| N9 | `PATCH /amaps/:id/joining-requests/:requestId` | The person who asked |
| N10 | T7 password link (unchanged; now stored without the link) | That person |

### Provisional assumptions used (no answer from the client yet)

- **Q-T8-1 (provisional):** the MVP rows N1 to N10. N11 to N13 not built (MVI1, MVI2).
- **Q-T8-2 (provisional):** email only. The emails of N2 to N9 are in Portuguese only (AC1), unlike the T7 emails,
  which are in PT and EN.
- **Q-T8-3 (provisional):** yes, a list per person in the application.
- **Q-T8-4 (provisional):** notifications cannot be turned off.
- **Q-T8-5 (provisional):** no reminder before a delivery (N11); N6 is the notice before the delivery.
- **N2 (provisional reading):** offers only exist after the opening (US3 AC6), so "a period is opened and has offers to
  subscribe" is sent when *each farm creates its offer* (FR-35 "new offers"), not at the opening.

### Domain model proposal (for Bruno, owner of the model; `docs/tp2/diagrams/domainModel/` not changed)

`Notification` (id, event: NotificationEvent, amapId 0..1, recipient: email address, subject, text, createdAt,
status: NotificationStatus {SENT, FAILED}, failure 0..1: NotificationFailure {NO_EMAIL_ADDRESS, SEND_ERROR}).
`NotificationEvent` = the 10 MVP events plus `ACCOUNT_INVITATION` (the T7 email to a person named without an account)
and `OTHER`. No association to Person: a person's notifications are those sent to their email (see open decision 2).

### Files changed

- Backend, new: `src/domain/notifier.ts`, `src/notifications/notificationEvents.ts`, `src/routes/notifications.ts`,
  `src/repositories/inMemoryNotificationRepository.ts`, `src/repositories/prismaNotificationRepository.ts`,
  `prisma/migrations/20261227014648_t8_notifications/`, `tests/notification.test.ts`.
- Backend, changed: `prisma/schema.prisma` (model `Notification`, three enums), `src/domain/notification.ts` (events,
  `Notification`, repository port, `notifyQuietly`, optional `EmailSender.unreachable`), `src/app.ts`, `src/server.ts`,
  `src/access/policy.ts` (one rule), and the routes `periodOffers.ts`, `subscriptions.ts`, `accountStatements.ts`,
  `deliveries.ts`, `joining.ts` (one call to the event after the action).
- **Code of other stories touched**: US2 `subscriptionPeriod.ts` and `notification.ts` (event and AMAP on the opening
  email; a farm with no address stored), US8 `basketComposition.ts` (same for the publication email), T7 `access.ts`
  (event on the password link and invitation emails), T7 `members/Join.tsx` (the "Notificações" item in the menu of a
  person without an AMAP), US9 `tests/exclusion.test.ts` (merge fix above).
- Frontend: new `src/notifications/` (`Notifications.tsx`, `api.ts`, `format.ts`, `format.test.ts`, `messages.ts`,
  `notifications.css`); changed `App.tsx`, `session/screens.ts`, `session/screens.test.ts`, `ui/index.tsx` (menu item
  with the `Bell` icon of lucide-react, already a dependency).

### Tests

Backend `tests/notification.test.ts`: 22 tests, one `describe` per criterion (AC1: N1 to N10 and the invitation, AC2,
AC3: send, storage and lookup failures, AC4, AC5, AC6). Frontend: `notifications/format.test.ts` (2) and one test in
`session/screens.test.ts`. All suites pass: backend 427, frontend 33; backend and frontend build. The PostgreSQL
repository was checked by hand against the development database (store per address, newest first, failed).

### Code review (`bmad-code-review`, 4 layers, 27/12)

Fixed: password links stored in plain text (now `[link]`); `NO_EMAIL_ADDRESS` never stored (now stored for US2, US8 and
the T8 events); N7 quantities without unit (now with the offer's content) and no notice when a delivery is corrected
back; N4 not sent when a Multibanco reference becomes paid, and a possible 500 after a Stripe payment was recorded;
mislabelled table columns; the person's own list without the result; stale error on the screen; tests added for the
Stripe path, the lookup failure (AC3), the invitation and the stored text without link.

### Open decisions for the owner

1. **Emails sent during the request.** Each route waits for its emails (one after another) before answering; with many
   co-producers (N2, N5) and a slow SMTP server the answer is slow. A queue or sending after the answer would fix it.
2. **A person's notifications are found by email address**, not by Person. Who later creates an account with an
   address that already received emails (e.g. a farm's contact address) sees them; who changes their email loses
   their history. Alternative: store the Person when there is one.
3. **N2 reading** (above): one email per farm offer per co-producer; with several farms, several emails per period
   (Resend free plan: 100 emails a day).
4. **N5 on every calculation**: a new calculation (200) sends the amounts again; the later periods recalculated by the
   carry-over (US5) are not notified.
5. **N3 on a change without differences**: a `PUT` with the same content still sends "alterada".
6. **Multibanco reference paid later** found by `refreshPending` (US4, not by a confirmation) is not notified.
7. **One email to all the addresses of a farm (US2)**: when it fails, every address is stored as failed.
8. **Emails in PT only** (AC1) while T7's are PT and EN; Jakub reads the screen in English but the email text in Portuguese.
9. **No paging** of the lists (`/me/notifications`, `/amaps/:id/notifications`).
10. **No component test of the screen** (the frontend has no testing library; adding one needs the group's agreement).

### Not done

N11 to N13 (MVI), push/WhatsApp (B-13), turning notifications off (FR-38), the report's activity diagrams.
