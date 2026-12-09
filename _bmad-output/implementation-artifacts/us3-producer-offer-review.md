# Code review: US3 Producer offer in a subscription period

**Scope:** what US3 adds on top of `main`, `b3651e8..eac5e2f` (commit `eac5e2f`, Leonor) · **Reviewer:** Bruno (Scrum Master), with AI reviewers · **Date:** 09/12/2026 · **Branch for the fixes:** `us3-review-fixes` (from `us3-producer-offer` with `main` merged in)
**Method:** `bmad-code-review` (4 independent AI reviewers: Blind Hunter, Edge Case Hunter, Verification Gap, Acceptance Auditor). Every finding was checked against the code before triage. D9 asks for a review by another member: Leonor wrote US3 and Bruno reviews it.
**Spec:** `_bmad-output/implementation-artifacts/us3-producer-offer.md` (AC1 to AC9, assumptions A1 to A9), domain model D7, D8, D12 and D14 · **Diff:** `app/` only, 14 files, +1283 / −19 (domain, both repositories, routes, Prisma schema and migration, tests, screen). `docs/`, the story file, the sprint status and the images were left out.

**Result:** 3 decisions needed · 5 patches · 6 defer · 15 rejected. Status: **the 5 patches are applied on 09/12** (branch `us3-review-fixes`). 103 tests pass (25 of them for US3). The backend and the frontend both build. The PostgreSQL storage was also checked by hand on a throwaway database. **The 3 decisions are open; they are for Bruno and the group to take.**

What is good:
- Domain names follow the model: PeriodOffer, PeriodOfferLine and PaymentOption (D7, D8, D14).
- The service owns the validation. The two repositories sit behind one port, and production wires the US1 and US2 repositories, so US3 reads the same catalogue and periods.
- The REST design is consistent with US1 and US2: 201 with `Location`, 404, 409, 422 and 400.
- AC1 to AC9 each have a `describe` block with tests.
- The screen uses `src/ui` and has a full set of PT/EN texts.
- The open assumptions (A1 to A9) are written down instead of being decided silently.

## Decision needed (for Bruno / the group: not decided by the reviewer)

- [ ] **[Decision D1] On the deployed app, no offer can be created until US2 step 5b**
  - **Where:** `server.ts` and `subscriptionPeriod.ts` `openPeriod`.
  - **The problem:** AC6 and A1 accept an offer only in an OPEN period. Since the US2 review (D1, patch P6), the deployed app refuses to open a period: `NoProducersYet.ready = false` gives 409 `NOTIFICATIONS_NOT_READY`. So in production no period is ever open. The `/offer` screen lists only open periods and stays empty. US3 can be shown only with the tests or the in-memory server.
  - **Options:**
    - (a) Keep AC6. Make US2 step 5b (the real producer directory and email) the next task. Until it is done, say in the report and in the sprint review that US3 is shown on the in-memory server.
    - (b) Accept offers on DRAFT periods too. This changes AC6 and A1, and producers would offer before the management has finished the dates.
    - (c) Add a temporary "open without notifying" action for the pilot. This undoes US2 D1.
  - **Recommendation: (a).** It keeps the order the brief describes (the management defines and opens the period, then the producers offer) and does not undo a decision the group already took on US2. The gap closes when 5b is done.
- [ ] **[Decision D2] The basket's composition per delivery date (A4, domain model D4)**
  - **The problem:** a basket line of the offer points to the basket as US1 stores it, with one composition. The domain model gives a Basket one BasketComposition per date, and the client answered Q1: the content changes on each delivery. The story itself leaves this "to decide with Bruno".
  - **Options:**
    - (a) Build it in US3: the producer sets the content of each basket for each chosen date.
    - (b) Leave it out of US3 and put it in the backlog as a catalogue item for Sprint 2, linked to US1 and US6. Record in the story and the report that US3 uses the basket's single composition for now.
    - (c) Treat it as part of US6.
  - **Recommendation: (b).** The brief's US3 asks for dates, catalogue items per date and payment options, not the content per date. Adding it now would mean inventing the screen and the rules (when the content is fixed, who sees it) before the group asks the client. It is a real gap against D4, so it has to stay visible in the backlog.
- [ ] **[Decision D3] Changing an offer replaces its lines and payment options with new ids (A5 and US4)**
  - **Where:** `periodOffer.ts` `parsePaymentOptions` and `prismaPeriodOfferRepository.ts` `update`.
  - **The problem:** every save deletes the lines and payment options and writes new ones, with new ids, even when nothing changed. Today nothing points to them. In US4, a Subscription keeps "the chosen payment option" (D15), and its SubscriptionLines point to offer lines. An edit after someone subscribes would then remove or break what the co-producer chose.
  - **Options:**
    - (a) Decide the A5 rule with US4: for example, the offer is locked, or only extended, once a co-producer has subscribed. Then change `update` to match.
    - (b) Change `update` now to keep the ids of unchanged lines and options.
  - **Recommendation: (a).** The fix depends on a rule the client has not given. Changing the code now would mean guessing that rule. Write it down as a US4 planning item.

## Patch (clear fix)

- [x] **[Patch P1] In PostgreSQL, lines and payment options come back in a random order** [`app/backend/src/repositories/prismaPeriodOfferRepository.ts`, `schema.prisma`]
  - **The problem:** lines and payment options were read ordered by `id`, and the ids are random UUIDs. The in-memory repository keeps the order sent, and the AC2 and AC3 tests expect that order. The deployed API would return them shuffled, and the screen would reorder the payment options on every reload. The repositories claim the "same contract".
  - **Source:** all four reviewers.
  - **Fix:** a `position` column on `PeriodOfferLine` and `PaymentOption`, in the new migration `20261209120000_us3_offer_order`, written from the order sent and used for reading.
- [x] **[Patch P2] The storage guard against two offers of the same producer in the same period is never tested** [`app/backend/tests/periodOffer.test.ts`, AC4]
  - **The problem:** the AC4 test creates twice in a row. The second request stops at the service's own check, so the repository's guard is never reached: the in-memory check, or `P2002` in PostgreSQL. Removing the guard breaks no test. This is the same gap as US2 P4.
  - **Fix:** a test that calls `PeriodOfferService.create` twice at the same time. It expects one success, one `OFFER_ALREADY_EXISTS` and one stored offer.
- [x] **[Patch P3] Some AC2, AC5 and AC7 tests check only the status** [`periodOffer.test.ts`]
  - **The problem:** an unknown kind (AC2), a missing `periodId` (AC5) and moving the offer to another period (AC7) assert only 422, so another 422 code would also pass. AC7 ("the period cannot be changed") had no test showing that a PUT which sends back the offer's own `periodId` is accepted.
  - **Source:** Blind Hunter.
  - **Fix:** assert `INVALID_FIELD` and `EMPTY_OFFER`, and add a PUT with the same `periodId` that gives 200.
- [x] **[Patch P4] "Oferta guardada." stays on screen after "Adicionar forma de pagamento"** [`app/frontend/src/periodOffers/PeriodOffer.tsx`]
  - **The problem:** every other change resets the saved message. Adding an option did not, so the screen says the offer is saved while it has unsaved changes.
  - **Source:** Blind Hunter.
  - **Fix:** `setSaved(false)` on add.
- [x] **[Patch P5] The PERIOD_NOT_OPEN message speaks of a closed period** [`app/frontend/src/periodOffers/messages.ts`]
  - **The problem:** "(ou já fechou)" / "(or has closed)", but a SubscriptionPeriod is only DRAFT or OPEN (US2, domain model). The text describes a state that does not exist.
  - **Source:** Acceptance Auditor.
  - **Fix:** remove the bracket in PT and EN.

**How the patches were applied (09/12):**
- **P1:** `position Int @default(0)` on both tables, `orderBy: { position: 'asc' }`, and the position written from the array index on create and update.
- **P2:** checked by mutation: with the in-memory guard removed, the new test fails.
- **Checked on PostgreSQL** (a throwaway database on the dev server, created and dropped for this check; not production):
  - all migrations apply, and `prisma migrate diff` finds no drift against the schema;
  - through the service and the three Prisma repositories: 6 lines and 6 options come back in the order sent, after a create and after an update in reverse order;
  - an update leaves no old rows;
  - the delivery dates come back in date order;
  - a second offer gives `OFFER_ALREADY_EXISTS`.

  This was a one-off check, not an automated test (see the defer below).
- **Tests and build:** `npm test`: 103 passing, 25 of them for US3. `npm run build`: the backend and the frontend both build.

## Defer

- [x] **[Defer] The PostgreSQL repository has no automated test** [`prismaPeriodOfferRepository.ts`, migrations]
  - **Why deferred:** there is no database in the test path. This is the same situation as US1 and US2.
  - **What was checked:** P1's order, the update replacing the rows, the CHECK and `P2002` → 409 were checked by hand once (above).
  - **Proposed:** the group decision already proposed in the US2 review applies: a PostgreSQL service in CI and one contract test shared by both repositories.
- [x] **[Defer] The frontend has no automated test** [`periodOffers/PeriodOffer.tsx` `onSave`, `api.ts`, `errorText`]
  - **Why deferred:** there is no frontend test runner (group decision, as in US2).
  - **If vitest is added, test that:**
    - only items with at least one date are sent;
    - an existing offer is saved with PUT, not POST;
    - every backend error code has an `err_` text in PT and EN.
- [x] **[Defer] Assumptions A1 to A9 are not confirmed by the group** [story file]
  - **Why deferred:** group decision.
  - **What the code enforces:** A1 (OPEN only), A2 (one offer per producer and period), A3 (free-text method, whole number of instalments) and A7 (no delete).
  - **To do:** record the group's answer and its date in the story. A4 and A5 are in decisions D2 and D3 above.
- [x] **[Defer] Any producer can offer in any AMAP's period; no authorisation** [`periodOffer.ts` `create`; A8, A9]
  - **Why deferred:** needs authentication and roles (T6, João) and the producer-to-AMAP link (P6 of US2, to be agreed by Leonor and Liane before step 5b).
  - **To do then:** when step 5b lists an AMAP's producers, US3 should refuse a producer that is not in the period's AMAP.
  - **Done for P6 (09/12, Bruno, branch `p6-producer-amap`):** creating or changing an offer needs an active `Supply`
    of the period's AMAP, else 403 `NOT_AN_AMAP_SUPPLIER`. The login part (only the farm's people) still waits for T6.
- [x] **[Defer] Deleting a catalogue item used in an offer would break the CHECK** [`migration.sql` of US3, `PeriodOfferLine_simpleOfferId_fkey`, `_basketId_fkey`]
  - **The problem:** the foreign keys are `ON DELETE SET NULL`, but the CHECK requires exactly one of the two to be set.
  - **Why deferred:** US1 has no delete for a SimpleOffer or a Basket, so this cannot happen today.
  - **To do then:** when a delete is added, change both keys to `RESTRICT` and answer 409 "in use".
- [x] **[Defer] The phone-width sidebar fix is copied into the US3 CSS** [`periodOffer.css`, `@media (max-width: 860px) .ui-sidebar`]
  - **The problem:** the global rule is the same as in the US2 screen's CSS. It belongs once in `src/ui/ui.css`.
  - **Why deferred:** `src/ui` is Bruno's, so Bruno decides whether to move it.

## Rejected

- **`createApp` defaults read empty repositories when only some services are injected** — rejected (low): production and every test inject all three services. The fix adds branches.
- **A repeated `?periodId=a&periodId=b` silently drops the filter** — rejected (low): the screen always sends one value.
- **A late answer after switching producer or period can overwrite the screen** — rejected (low): this needs a slow server and a fast switch, and the fix adds request tracking. US2 rejected the same thing.
- **Double-clicking "Criar oferta" shows 409 after a successful save** — rejected (low): the second request is refused correctly, and the fix adds a busy state (as in US2).
- **The offer loads for a `?period=` that is not open or not in the AMAP** — rejected (low): only an address typed by hand does this, and nothing can be saved without a period on screen.
- **Ids are not URL-encoded in the API client** — rejected (low): they are UUIDs from the API (as in US2).
- **Error texts drop the server's detail; `INVALID_FIELD` says "a field is missing"; no `err_INVALID_JSON`** — rejected (low): the screen never sends an unknown kind, another period or bad JSON. The translated text covers what a user can cause.
- **`formatDate(...).slice(0, 5)` assumes dd/mm** — false: `formatDate` always gives dd/mm/yyyy (NFR-14).
- **An item whose dates are all unticked is dropped without notice** — false: unticking every date is how an item is taken out of the offer.
- **No unique or foreign-key indexes on the line and option tables** — rejected (low): rows are written only through the service, which checks for duplicates, and the tables are small (as in US2).
- **The period check and the write of `update` are not atomic; `update` differs between repositories for an unknown id** — false: a period never leaves OPEN, and the service reads the offer before updating it.
- **`onDelete: Cascade` on lines and options contradicts D12** — false: D12 is about the domain model's associations (no UML composition). The cascade lets the repository replace the content on update, nothing deletes a PeriodOffer (A7), and US1's BasketLine does the same.
- **No test for editing an offer once the period is no longer open** — false: no state follows OPEN, so the branch cannot be reached. Revisit if a closing state is added.
- **No tests for a non-array `deliveryDateIds` or a huge `instalments`** — rejected (low): both go through the branches already tested (empty list, limit check).
- **The story says "33 new" tests** — rejected: the fix edits the spec under review. The real figure, 24 US3 tests before the review and 25 after, is written in the story's review section.
