# US2: Subscription period, delivery dates and producer notification

**Owner:** Liane · **Branch:** `us2-subscription-period` (from `main`, 07/12) · **Sprint:** 1 · **Due:** 07/12/2026
**Status:** done for Bruno's test (09/12): steps 2 to 6 done. Step 5b completed by Bruno on 09/12: producers (P6), the
farm's people also emailed (T6), and real email by SMTP through Resend (branch `us2-email-us1-packaging`; the
`email-sender` branch was never pushed). **Done 12/12** (Liane): storing each Notification moves to Sprint 2
(backlog B-03, MVI1); report sections 6.1 and 7.2 are in the report
**Depends on:** T3 domain model (done), T5 code project (done), T6 authentication and roles (done 09/12 by Bruno, see `t6-authentication.md`).
**Shares with US1:** the **Producer** class. US1 (Leonor, branch `us1-product-catalogue`, in review) already
creates `Producer`, the domain types (`Quantity`, `Money`, `DomainError`) and a Prisma migration. US2 starts
from `main` (Liane, 07/12) and does not touch Producer until US1 is merged; only step 5 (notification) needs it.

## User story (brief, section 1.3, US2)

> Como Gestor da AMAP quero definir um período de subscrição com uma determinada duração
> (e.g., semestral), definindo datas de início e fim, bem como as datas nas quais serão
> realizadas entregas (dentro do período), notificando de forma automática os produtores do
> início do processo.

As an AMAP Manager I want to define a subscription period of a given length (e.g. six months),
with start and end dates and the delivery dates within the period, and the producers are
notified automatically that the process has started.

## Sources

Order of authority (AGENTS.md): brief → TP2 domain model → TP1 SRS. Where the SRS and the brief disagree,
the brief and the TP2 domain model win.

| Source | What it gives US2 |
|---|---|
| Brief, US2 | The story above |
| [Domain model](../../docs/tp2/diagrams/domainModel/DomainModelTP2EN.md) | Classes **AMAP**, **AMAPManager**, **SubscriptionPeriod**, **DeliveryDate**, **Producer** |
| [TP1 SRS, final](../../docs/tp1/srs/engreq_tp1_SRS_g002_final.pdf), FR-17 and Table 27 | "AMAP management opens a cycle → notifies the active members" |
| SRS Table 70 (CYCLE) | Status *draft → open → closed for subscriptions → running → ended*; dates: opening ≤ subscription deadline ≤ start < end; no "length" field (length comes from the dates) |
| SRS Table 40 (use case FR-35) and Table 95 (NOTIFICATION) | Only active members are notified; email by default; each notification is recorded; a failed channel is recorded; notification type "cycle opening" |
| NFR-04 | Authentication; each role only accesses what it needs |
| NFR-14 | Dates in dd/mm/yyyy, Portuguese time zone |
| NFR-15 | Notifications by email (push optional, when the user turns it on) |
| NFR-22, NFR-24 | Multi-AMAP, each AMAP's data kept separate; a producer may be a member of **more than one AMAP** |

Differences with the SRS, where the brief wins: in TP1 each delivery date belonged to a producer, with a
pick-up point and a time slot; in US2 the AMAP Manager sets the period's delivery dates. The SRS notifies
"the active members" when a cycle opens; US2 notifies the producers.

## Proposals (Liane, 07/12, from the SRS): decided by Liane as US2 owner on 09/12 (P6 by Bruno)

| # | Proposal | Why |
|---|---|---|
| P1 | A period is created as **draft**; the manager adds the delivery dates and then **opens** it; the producers are notified **when it opens**, not when it is created | Answers Q-US2-1. The dates are added after the period is created, so an email at creation would have no dates, and every correction would need a second email. The brief speaks of "the start of the process"; the SRS has the draft → open status and "opens a cycle → notifies" |
| P2 | Only two statuses in Sprint 1: **draft** and **open** | The other SRS statuses (closed for subscriptions, running, ended) only make sense with subscriptions (US4) and deliveries (US6); a status is easy to add later |
| P3 | No "duration" field: the length is the result of the start and end dates; the screen may offer a shortcut ("6 months") that fills in the end date | Answers Q-US2-2. Storing both would allow values that disagree; the SRS CYCLE has no length field |
| P4 | Only **producers** are notified when the period opens, not co-producers | The brief says producers; at this point only producers have something to do (create their offer, US3); co-producers are told later, when there are offers |
| P5 | Once a period is **open**, its delivery dates cannot be changed (Sprint 1) | Answers Q-US2-4 for now. The SRS "date change" notification goes to the backlog |
| P6 | A producer can belong to several AMAPs (Producer–AMAP many-to-many) | NFR-24. Changes US1's Producer: agree with Leonor before step 5b. **Decided by Bruno, 09/12:** domain model association Producer "supplies" AMAP (`Supply`), `active` per link; the farm's contact email on Producer, optional; the farm's people (FarmMember, T6) to be notified too once they exist. Liane and Leonor to be told |
| P7 | A period cannot be opened without at least one delivery date | The opening email gives the delivery dates (AC4); a period with no dates gives the producers nothing to offer on (US3) |

## Acceptance criteria

| # | Criterion | Source |
|---|---|---|
| AC1 | The AMAP Manager creates a SubscriptionPeriod for their AMAP with a start date and an end date; it starts as **draft**; the end date must be after the start date, otherwise the period is refused | Brief; SRS Table 70; P1 |
| AC2 | The AMAP Manager adds DeliveryDates to a draft period; a date outside [start, end] is refused | Brief ("dentro do período") |
| AC3 | The same delivery date cannot be added twice to the same period | Proposal (to confirm, Q-US2-5) |
| AC4 | When the manager opens the period, every active Producer of that AMAP receives an automatic email with the period and its delivery dates; the result of each email (sent or failed) is reported, and a failed email does not undo the opening | Brief, SRS Table 40, NFR-15; P1, P4, P7 |
| AC5 | Only an AMAP Manager of that AMAP can create, change or open its periods; other roles and other AMAPs' managers are refused | NFR-04, NFR-22 |
| AC6 | The periods of an AMAP, with their delivery dates and status, can be listed and seen; dates shown as dd/mm/yyyy on screen | NFR-14 |
| AC7 | An open period cannot be opened again, and its delivery dates cannot be changed | P5 |

## Open questions

| # | Question | Who | Status |
|---|---|---|---|
| Q-US2-1 | When does "the process start"? | Liane | Decided 09/12: P1 |
| Q-US2-2 | Is the duration a field or the result of the dates? | Liane | Decided 09/12: P3 |
| Q-US2-3 | Can two periods of the same AMAP overlap? | Liane | Decided 09/12: **no**. The periods of one AMAP follow each other (e.g. four quarters cover the year); back-to-back periods (31/03 then 01/04) are allowed. Why: US5 carries the balance from "the previous period" and US7 counts each delivery in one period; producers with different rhythms choose their own dates inside one period (domain model D8). Create or change → 409 `PERIOD_OVERLAP`; other AMAPs are not affected (NFR-22) |
| Q-US2-4 | Can delivery dates change after the period opens? | Liane | Decided 09/12: P5 |
| Q-US2-5 | Can two deliveries fall on the same date (e.g. different pick-up points)? | Liane | Decided 09/12: no (AC3); several producers deliver on the same DeliveryDate through their offers (US3). Several pick-up points stay in the backlog (FR-24) |
| Q-US2-6 | **Subscription deadline** (FR-17): does it enter US4 (subscriptions) or Sprint 2? Without it, co-producers can subscribe at any time, even in the middle of the period. If it enters US4, the field lives in the period and US2 can have it as optional | **Jakub (US4)** | Passed to the US4 owner on 09/12: out of US2 (not in the brief's text) |
| Q-US2-7 | Which producers are notified? | Group | SRS Table 40: active members only (AC4) |

## Technical notes

- **REST resources:** `POST/GET /api/amaps` (only until T6 creates AMAPs properly), `POST/GET
  /api/amaps/{amapId}/subscription-periods`, `GET /api/subscription-periods/{id}`; later
  `POST/GET /api/subscription-periods/{id}/delivery-dates`, `DELETE .../delivery-dates/{deliveryDateId}`
  (each date has an id, so US3 and US4 lines can point to it) and
  `POST /api/subscription-periods/{id}/opening` (200 with the open period and the result of each email;
  409 if already open; 422 if it has no delivery dates).
  Status codes as in US1: 201 + `Location` on creation, 400 malformed JSON, 422 invalid data,
  403 not this AMAP's manager, 404 not found, 409 conflict (duplicate date, already open).
- **Domain types:** `CalendarDate` (a day, no time zone; ISO `YYYY-MM-DD` in the API) and `DateRange`
  (start < end) in `domain/calendarDate.ts`; `DomainError` in `domain/errors.ts`. US1 has the same
  `DomainError` in `domain/types.ts`: when both are in `main`, keep one class.
- **Email in development:** a free local mail catcher in docker-compose (e.g. Mailpit), so no real
  email is sent; the sender is behind an interface so a real service can replace it later.
- **Authentication:** T6 done (09/12). AC5 is tested in `tests/access.test.ts` ("an AMAP manager runs their own AMAP's periods and producers, not another AMAP's"); the rules are in `src/access/policy.ts`.

## Steps (one at a time, each reviewed before the next)

1. ~~Story and acceptance criteria~~ (this file; proposals P1–P6 to confirm with the group)
2. ~~Domain types and Prisma models: AMAP (minimal), SubscriptionPeriod with status~~ (07/12)
3. ~~API: create and list periods (AC1, AC6) with tests~~ (07/12; AC6 for periods only, delivery dates come in step 4)
4. ~~API: delivery dates (AC2, AC3, AC7) with tests~~ (07/12; AC7 tested with the period put in OPEN directly, until step 5 adds the action)
5. Opening and notification to producers by email (AC4, AC7)
   - ~~**5a**: open action, email text, producers and email behind two ports (`ProducerDirectory`, `EmailSender`), tested with fakes~~ (07/12)
   - **5b**, producers ~~(P6)~~ (09/12, Bruno, branch `p6-producer-amap`, merged into `main` on 09/12): `Supply` (Producer "supplies" AMAP,
     `active` per link) with `PUT /api/amaps/{amapId}/producers/{producerId}`, `GET /api/amaps/{amapId}/producers`,
     `GET /api/producers/{producerId}/amaps`; optional `email` on Producer (`POST` and new `PATCH /api/producers/{id}`);
     `SupplyProducerDirectory` replaces `NoProducersYet`, so periods can be opened again (review D1 no longer blocks).
     A supplier with no email is reported as `FAILED` with `reason: NO_EMAIL_ADDRESS`; a send error has
     `reason: SEND_ERROR`. US3 now refuses an offer from a producer that is not an active supplier of the period's
     AMAP (403 `NOT_AN_AMAP_SUPPLIER`). Checked by hand on a throwaway PostgreSQL (migrations, links, opening, 403).
     ~~Screens to link producers to an AMAP and to give a farm its email~~ (Bruno, 09/12, `AmapProducers.tsx`, F1/F2). **Still to do:**
     ~~when T6 adds FarmMember, also email the farm's people~~ (done 09/12, see below).
   - ~~**5b**, real email~~ (09/12, Bruno; the `email-sender` branch was never pushed, so it was written again):
     `SmtpEmailSender` (`src/notifications/smtpEmailSender.ts`, nodemailer) sends by SMTP through Resend from
     `noreply@b-host.me` (domain verified 09/12). The server chooses it from the environment (`SMTP_HOST`,
     `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`; set in `app/.env.prod` on hpserver, see
     `infra/deploy/README.md`); without `SMTP_HOST` it prints the email (`ConsoleEmailSender`, development and tests).
     Timeouts of 10 to 20 s, so an unreachable SMTP server gives `SEND_ERROR` instead of a hanging request.
   - ~~**5b**, the farm's people~~ (09/12, Bruno): `SupplyProducerDirectory` adds the emails of the farm's people
     (FarmMember, T6) to the farm's contact email; one email per farm, addresses without repeats; a farm with no
     contact email but with people is notified.
   - **Open decision:** the SRS records every notification (NOTIFICATION entity), but the TP2 domain model has no
     Notification class ("behaviour belongs to the activity diagrams"). For now the opening answer reports each
     result and nothing is stored. Storing it means adding Notification to the domain model (Bruno)
   - **Decided 12/12 (Liane, US owner): moved to Sprint 2.** Sprint 1 meets the brief ("notificando de forma
     automática os produtores") and AC4 (each result reported to the manager). Keeping each notification and its
     result (SRS FR-35, NOTIFICATION) is backlog item B-03 (MVI1, report section 3.2); the new domain-model class is
     for Bruno and the group to decide at Sprint 2 Planning
6. ~~Screens: create period, add dates, open, see the list~~ (07/12): `app/frontend/src/subscriptionPeriods/`.
   One screen: choose or add an AMAP (temporary until T6) · create a period (draft) · list of periods (dd/mm/yyyy,
   number of dates, Draft/Open) · the chosen period's dates, add (the date picker only offers days inside the
   period) and remove while draft · "Open period and notify producers" (asks for confirmation; disabled with no
   dates) · after opening, how many producers were notified and which emails failed. UI in Portuguese and English;
   error messages from the API, with dates as dd/mm/yyyy
   - **Look (07/12, Liane's request; replaced the same day by Bruno's base components, see Verification):** restyled after the TP1 mockups (`docs/tp1/srs/mockups`, D14 and D07):
     dark green sidebar with the project logo and the menu, cream page, white rounded cards, sand panels,
     small-caps labels, serif titles, pill buttons and status pills (Draft amber, Open green), delivery dates
     as day tiles ("TUE 06/07/2027"), periods named "January – June 2027". The AMAP choice moved to the sidebar.
     Errors appear as a message fixed at the bottom of the screen. The theme lives in `src/index.css` with the
     variable names the screens already use, so US1's screen takes the same colours after the merge; the page
     frame is `src/layout/AppShell.tsx`. Logo cropped from the mockups (`public/logo.png`, the project's logo).
   - **Languages (07/12, Liane's request; TP1 NFR-13):** PT / EN switch (now in the page header), Portuguese by default
     (pilot AMAP Porto, mockups in Portuguese); the choice is kept in the browser and sets the page language.
     No library: `src/i18n/` (context and `useT`) and each screen's texts in both languages
     (`subscriptionPeriods/messages.ts`). Month and weekday names follow the language ("Janeiro – Junho 2027",
     "TER"); dates stay dd/mm/yyyy in both (NFR-14). API errors are shown by their code in the chosen language.
     The producers' email stays in Portuguese. US1's screen is still English-only: to translate after the merge.
7. Report material: screenshots, activity diagram 6.1, story map entry

## Tests (steps 2 to 4)

`app/backend/tests/subscriptionPeriod.test.ts`, `describe` blocks named after the criteria:

| AC | What is tested |
|---|---|
| AC1 | 201 + `Location`, status DRAFT; end equal to or before start → 422; missing, malformed (`01/01/2027`) or impossible (`2027-02-30`) dates → 422; unknown AMAP → 404; malformed JSON → 400 |
| AC6 | Lists only that AMAP's periods, by start date (NFR-22); one period by id; unknown period or AMAP → 404 |
| — | AMAP (support until T6): created with a name, blank name → 422 |

| AC2 | Add a date: 201 + `Location`, shown in the period; first and last day accepted; before or after the period → 422; missing or impossible date → 422; unknown period → 404; remove while draft → 204, then 404 |
| AC3 | Same date twice in a period → 409; another AMAP's period may use the same date |
| Q-US2-3 | Four back-to-back quarters → 201; a new period sharing the first day, the last day, inside or around another one of the same AMAP → 409 `PERIOD_OVERLAP`; another AMAP on the same days → 201; changing the end, or only the start, onto another period → 409; shrinking or growing without clashing → 200; an **open** period also blocks an overlapping new one → 409 |
| AC6 | Delivery dates listed in calendar order, also inside the period list |
| AC4 | Opening: 200, status OPEN, one email per producer of that AMAP only (fake producer list); email subject and text with the AMAP name, the period and the delivery dates as dd/mm/yyyy; a failing address → FAILED, the others SENT, the period stays open; no delivery dates → 422 (P7); unknown period → 404 |
| AC7 | A second opening → 409 and no more emails; add or remove a date after opening → 409 |

Result (07/12, step 5a): `npm test` → **22 tests passing** (21 US2 + health). `npm run build -w backend` compiles.

Result (09/12, Q-US2-3, branch `us2-period-overlap`): `npm test` → **144 tests passing** after rebasing on `main` with T6 (6 new, 2 of them from the code review in [us2-period-overlap-review.md](us2-period-overlap-review.md)); backend and frontend build.
New error text `err_PERIOD_OVERLAP` in PT and EN on the periods screen. Known limit: the overlap check reads the
AMAP's periods and then writes (check-then-act, like the review defer on concurrent opening): two managers creating
overlapping periods at the same instant could both pass; one manager per AMAP makes this unlikely (revisit with T6).

## Verification

- **PostgreSQL** (checked 07/12, Docker Desktop running): `prisma migrate deploy` applied
  `20261207120000_us2_subscription_period`; `prisma migrate diff` shows no difference between the
  database and the schema. With `npm run dev:backend` (Prisma repository), the API was tried by hand:
  create (201 + `Location`), list by start date, get by id, end before start (422), impossible date (422),
  unknown AMAP (404). The dates are stored as `DATE` exactly as sent (no time-zone shift).
  The automated tests still use the in-memory repository.
- **PostgreSQL, step 4** (07/12): migration `20261207130000_us2_delivery_dates` applied; both US2 migrations
  also applied in order on an empty scratch database, with no difference from the schema. Tried by hand:
  dates added out of order come back in calendar order; outside the period → 422; duplicate → 409;
  five simultaneous requests for the same date → one 201 and four 409 (the unique constraint
  `(periodId, date)` holds); delete → 204; period set to OPEN in the database → 409.
- **PostgreSQL, step 5a** (07/12): opening with no dates → 422; five simultaneous openings → one 200 and four
  409, status OPEN (the conditional update lets only one request open it, so producers are emailed once).
  The server log shows the `NoProducersYet` warning: nobody is notified until step 5b.
- **Merge with US1:** both branches change `app.ts`, `server.ts` and `schema.prisma`, and both define
  `DomainError` (`domain/types.ts` in US1, `domain/errors.ts` here). Expect small conflicts; keep both
  routers and one `DomainError` with all the statuses.

- **Screens, step 6** (07/12, in the browser against PostgreSQL): created an AMAP and a period; end before
  start → error shown; added 3 dates (listed in order) ; the same date again → "the period already has a
  delivery on 12/01/2027"; removed a date; opened the period → status Open, dates locked, "No producers to
  notify yet" (until step 5b). Also checked at phone width (375 px). `npm run build -w frontend` compiles;
  `npm run lint -w frontend` shows one warning (loading data inside an effect, the same as US1).
  **Screenshots for the report** are left for after step 5b, so the opening message shows real producers.
- **Merge with US1:** both branches also change `app/frontend/src/App.tsx`; when both are in main, the app
  should show both screens (e.g. two links or tabs).

- **Languages** (07/12, browser): Portuguese by default, EN switch translates the whole screen and back; an
  error (end before start) shown as "A data de fim tem de ser depois da data de início."; weekdays TER/TUE;
  a period inside one month is named "Dezembro 2026". Build and tests unchanged; lint: the same one warning.
- **Restyle** (07/12, browser, 1280 px and 375 px): period list and details, day tiles, duplicate date →
  error message at the bottom, opening → "Period opened" message; build, tests (22) and lint (same one
  warning) unchanged.
- **Bruno's base components** (07/12, browser, 1366 px and 375 px): the screen now uses `src/ui` from main
  (AppShell with the manager menu, PageHeader, Card, Table, Badge, TextField, SelectField, Notice, Tabs,
  `formatDate`), as the new `AGENTS.md` rule asks; my own shell, theme and logo were removed. Brought from main
  without a merge: `src/ui/`, `src/index.css`, `app/frontend/package.json`, `app/package-lock.json` (identical
  to main). Checked: periods table, "Ver datas", add a date, duplicate date → error message, EN and back, `/ui`
  still works. Build and tests (22) unchanged; lint: the same one warning, plus three in `src/ui/index.tsx`
  (Bruno's file). Left for Bruno: the sidebar menu is in Portuguese only (`NAV` in `src/ui/index.tsx`), and at
  phone width the menu row widens the page (`.ui-sidebar` needs `min-width: 0`; fixed for now in
  `subscriptionPeriods.css`).
- **Logo** (07/12, at Liane's request): the basket icon in the sidebar (`AppShell` in `src/ui/index.tsx`,
  `.ui-brand-logo` in `src/ui/ui.css`, Bruno's files) replaced by the logo of the TP1 mockups
  (`public/logo.png`, 88×88 px, cropped from mockup D14). To tell Bruno; a larger or SVG original is better.
  The browser tab icon (`index.html`) is the same logo; Vite's default `public/favicon.svg` removed.

- **Merge of main** (07/12, not committed yet, for Liane to review): main brought US1 (catalogue, reviewed by
  Bruno), the deploy and Bruno's `src/ui`. Conflicts resolved: `schema.prisma` keeps the US1 and US2 models;
  `app.ts` and `server.ts` wire both services; one `DomainError` (in US1's `domain/types.ts`, statuses widened
  to 403 | 404 | 409 | 422; `domain/errors.ts` re-exports it and keeps US2's helpers); `App.tsx` shows the
  catalogue at `/` and the periods at `/periods` until T6; `main.tsx`, `src/ui` and `AGENTS.md` keep this
  branch's version (language provider, mockup logo, PT/EN rule); `sprint-status.yaml` and the AI-use log
  keep both sides. Checked: the four migrations apply in order on an empty database with no difference from
  the schema (US1's two applied to the local database); 69 tests pass (48 US1, 21 US2); frontend build OK,
  lint only the old warnings; in the browser both screens load, and on PostgreSQL a delivery date is added
  (201), refused when repeated (409) and removed (204). US1's screen is still English-only and outside
  Bruno's `src/ui`: Leonor's to adapt.
- **Sidebar menu in PT/EN** (07/12, Liane's request): `NAV` in `src/ui/index.tsx` (Bruno's file) now has each
  label and area in Portuguese and English, and `AppShell` shows them in the language chosen on the screen.
  Checked in the browser (EN and back; `/ui` still works); build, 69 tests, lint unchanged. To tell Bruno.
- **US1 screen with the base components** (07/12, Liane's request; Leonor's screen): `catalogue/Catalogue.tsx`
  rebuilt with `src/ui` (producer menu, cards, tables, badges, filter tabs) and texts in PT/EN
  (`catalogue/messages.ts`, units and API errors translated); same forms and API calls as before; `catalogue/api.ts`
  throws the error code. Shared between the two screens: `shared/apiError.ts`, `i18n/LanguageSwitch.tsx`.
  Checked in the browser: producer, family, type, product, simple offer and basket created; a basket with no
  products → translated error; EN and back; 375 px (the two-column grid is one column on phones). Build,
  69 tests, lint unchanged. Test data left in the local database ("Quinta do Teste"). To tell Leonor.

- **Code review** (07/12, Liane with AI reviewers, agreed with Bruno): report in
  [us2-subscription-period-review.md](us2-subscription-period-review.md). Decisions D1 (no opening until
  producers can be notified) and D2 (correct or delete a draft period) taken by Liane; 7 patches applied on
  `us2-review-fixes`; 78 tests passing (47 US1, 1 health, 30 US2). Until step 5b, **periods cannot be opened**
  (409 `NOTIFICATIONS_NOT_READY`, button disabled with an explanation).

### Screen changes (Bruno, 09/12, after testing the screen)

- The new-period form and the period-dates form open in a modal (`Modal` in `src/ui`); the AMAP choice only shows
  when the person manages more than one AMAP. Quick lengths (3 months, 6 months, 1 year) fill in the end date.
- **Several delivery dates at once**: weekday, "every 1/2/3/4 weeks" and first delivery, with a preview; offered
  when the period is created and in the period card ("Várias datas…"). Dates already there are skipped.
- **Domain model kept**: the repetition is not stored and there is no new class. Each date is added through the
  existing `POST .../delivery-dates` as one DeliveryDate, so the rules (inside the period, no duplicates, only
  while DRAFT) stay in the domain. The helper is `subscriptionPeriods/recurrence.ts` (frontend only).
- Fixed: the "all producers are already in this AMAP" hint overlapped the last row of the producers table.
- Opening (found in production): the page looked unchanged while the emails were being sent. The button now
  says "A abrir e a enviar os emails…" and is disabled, and the emails go out at the same time (one per farm).
- Liane (US2 owner) not consulted yet.

### Subscription deadline on the period (Bruno, 10/12; reviewed by Liane, 12/12)

- Bruno added the optional **subscription deadline** (TP1 FR-17, domain model D17) to SubscriptionPeriod while
  building US4 (answer to Q-US2-6): `PUT /api/subscription-periods/{id}/subscription-deadline` with `{ "date" }`,
  only the AMAP's managers, before the first delivery (422 `DEADLINE_AFTER_FIRST_DELIVERY`); the "Data-limite das
  subscrições" box on `/periods` (`subscriptions/SubscriptionDeadline.tsx`). After it, US4 answers 409
  `SUBSCRIPTIONS_CLOSED`.
- Liane's review (12/12, branch `us2-deadline-fixes`), two fixes with tests in `tests/subscriptionPeriod.test.ts`:
  1. A delivery date on or before the deadline is refused (422 `DELIVERY_NOT_AFTER_DEADLINE`, PT/EN message on
     the screen); before, adding an earlier date left the deadline after the first delivery.
  2. A `PUT` without `date` (missing, other name, empty) is refused (422 `INVALID_FIELD`) and keeps the deadline;
     only `{ "date": null }` removes it. Before, a mistyped request removed it with 200.
- Left for the group: the deadline can still be changed once the period is open, even after it has passed (this
  reopens or closes subscriptions without telling the co-producers), and `POST .../opening` also accepts
  `subscriptionDeadline`, which the screen does not use and no test covers.
- Files: `backend/src/domain/subscriptionPeriod.ts`, `backend/src/routes/subscriptionPeriods.ts`,
  `backend/tests/subscriptionPeriod.test.ts` (3 tests), `frontend/src/subscriptionPeriods/messages.ts`. 238 tests pass.

### Review of Bruno's additions of 09/12 (Liane, 12/12)

Commits `a5bba9a` (P6 farms that supply the AMAP), `18787b4` (T6 access rules for periods), `c91e600` (email by SMTP
through Resend, also to the farm's people), `b596e65` (period forms in modals, repeated delivery dates) and `48e6e97`
(opening button shows the sending state, emails sent at the same time). Read against the brief, AC1–AC8 and the domain
model; the 60 US2, supply and email tests pass; the access rules (only the AMAP Manager of that AMAP) are right and the
SMTP password is only read from the environment.

- **Fixed:** the length shortcut gave a wrong end when the period starts on a day the last month does not have
  (31/08/2027 + 6 months → 01/03/2028 instead of 29/02/2028; 31/01/2027 + 1 month → 02/03/2027). Now the period ends
  on that month's last day. `frontend/src/subscriptionPeriods/recurrence.ts`, 4 tests in `recurrence.test.ts`
  (the first frontend tests: `npm test` now runs the backend and the frontend tests, so CI runs them too).
- **Fixed:** an out-of-date comment in `backend/src/domain/supply.ts` said anyone could link a farm to an AMAP; since
  T6 only the AMAP Manager of that AMAP can.
- **Open, for Liane:** the opening email goes to every person of the farm, also those without the OFFER permission,
  and it says "Já pode criar a sua oferta". Either only the farm's contact and the people with OFFER, or as it is.
- **Suggestions for Sprint 2:** the email could carry the link to the platform and the subscription deadline (D17)
  when there is one. When several repeated dates are added and one request fails, the dates before it stay added
  (the screen shows the error).

### Sprint 1 Review fix F1 (Liane, 13/12)

The Sprint 1 Review demo (`docs/tp2/SprintReview1EN.md`, step 4) found that adding a farm to the AMAP together with
its contact email was refused ("You do not have permission"): the screen saved the email before linking the farm, and
the access rule lets an AMAP Manager change a farm's email only once the farm supplies that AMAP. Fix: the add action
moved to `addSupplier.ts`, which links the farm first and saves the email after; 2 tests in `addSupplier.test.ts`.
Checked in the browser on the local review database: PUT link 201, then PATCH email 200, farm shown active with its
email.

## Files changed

- 09/12 (Bruno), real email and the farm's people: `src/notifications/smtpEmailSender.ts` (new),
  `consoleEmailSender.ts` (was `temporaryAdapters.ts`), `supplyProducerDirectory.ts`, `domain/notification.ts`
  (`addressesOf`), `domain/subscriptionPeriod.ts`, `server.ts`, `app.ts`, `scripts/createAccounts.ts`;
  `tests/email.test.ts` (new), `tests/subscriptionPeriod.test.ts`; `backend/package.json` and `package-lock.json`
  (nodemailer); `docker-compose.prod.yml`, `backend/.env.example`, `app/.gitignore` (`.env.prod`),
  `infra/deploy/README.md`; frontend `subscriptionPeriods/messages.ts` (who gets the email). Checked by hand with a
  local SMTP server: opening a period as the manager sent one email per farm, to the farm and its people
  (screen: "2 de 2 produtores notificados por email"). 154 tests passing.

- `app/backend/src/domain/calendarDate.ts` (`CalendarDate`, `DateRange`), `app/backend/src/domain/errors.ts`
- `app/backend/src/domain/subscriptionPeriod.ts` (AMAP, SubscriptionPeriod, service)
- `app/backend/src/repositories/inMemorySubscriptionPeriodRepository.ts`, `app/backend/src/repositories/prismaSubscriptionPeriodRepository.ts`
- `app/backend/src/domain/notification.ts` (ports, email text), `app/backend/src/notifications/temporaryAdapters.ts`
- `app/backend/src/routes/subscriptionPeriods.ts`, `app/backend/src/app.ts`, `app/backend/src/server.ts`
- `app/backend/prisma/schema.prisma`, `app/backend/prisma/migrations/20261207120000_us2_subscription_period/`, `20261207130000_us2_delivery_dates/`, `migration_lock.toml`
- `app/backend/tests/subscriptionPeriod.test.ts`
- Step 5b, P6 (Bruno, 09/12): `app/backend/prisma/schema.prisma` and `migrations/20261209130000_p6_producer_supply/`;
  `src/domain/supply.ts`, `src/repositories/inMemorySupplyRepository.ts`, `prismaSupplyRepository.ts`,
  `src/routes/supplies.ts`, `src/notifications/supplyProducerDirectory.ts`; changed: `src/domain/notification.ts`,
  `subscriptionPeriod.ts`, `types.ts` and `catalogue.ts` (Producer email), `periodOffer.ts` (supplier check),
  `routes/catalogue.ts` (PATCH producer), the catalogue repositories, `notifications/temporaryAdapters.ts`
  (`NoProducersYet` removed), `app.ts`, `server.ts`; tests `tests/supply.test.ts` (13 new) and the setup of
  `tests/periodOffer.test.ts`; frontend texts in `subscriptionPeriods/` and `periodOffers/messages.ts`
- Findings F1 and F2 of the persona walkthrough (Bruno, 09/12, `docs/tp2/PersonaTestSprint1EN.md`): new
  `app/frontend/src/subscriptionPeriods/AmapProducers.tsx` (section "Produtores da AMAP" on `/periods`: add a
  producer to the AMAP with an optional email, change the farm's email, deactivate/reactivate; the opening box
  warns when no producer is active); `api.ts`, `messages.ts` (PT/EN), `subscriptionPeriods.css`,
  `SubscriptionPeriods.tsx`; side menu: `src/ui/index.tsx` and `ui.css` (items open their screen, items not built
  are disabled and marked "em breve"), `onNavigate` no-op removed from the three screens. Checked in the browser;
  no frontend tests exist yet
- `app/frontend/src/App.tsx`, `app/frontend/src/subscriptionPeriods/` (`api.ts`, `SubscriptionPeriods.tsx`, `subscriptionPeriods.css`)
- `app/frontend/src/i18n/` (`language.ts`, `LanguageProvider.tsx`), `app/frontend/src/main.tsx`, `app/frontend/src/subscriptionPeriods/messages.ts`
- `app/frontend/index.html` (title, tab icon); `public/favicon.svg` removed; `app/frontend/src/ui/`, `src/index.css`, `package.json`, `app/package-lock.json`
  taken from main (Bruno's base components; only the logo changed in `ui/index.tsx` and `ui/ui.css`);
  `public/logo.png` (mockup logo); `src/layout/` removed
- 09/12 (Bruno): `subscriptionPeriods/SubscriptionPeriods.tsx`, `RepeatedDates.tsx`, `recurrence.ts`, `messages.ts`, `subscriptionPeriods.css`; `ui/index.tsx`, `ui/ui.css`, `ui/README.md` (`Modal`)
- 13/12 (Liane, Review fix F1): `subscriptionPeriods/addSupplier.ts` and `addSupplier.test.ts` (new), `AmapProducers.tsx`
