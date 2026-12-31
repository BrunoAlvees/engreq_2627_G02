# T7: accounts, joining an AMAP and people in several AMAPs

**Owner:** Leonor · **Sprint:** 2 · **Due:** 02/01/2027
**Status:** review: AC1 to AC17 implemented on branch `t7-accounts-and-joining` (hpserver agent, 27/12: part 1 AC1 to
AC9, part 2 AC10 to AC17), not reviewed yet by the owner. Acceptance criteria are still the 26/12 **proposals** (see
"Implementation" below).
**Continues:** [T6 authentication and roles](t6-authentication.md) (in `main`).

This is not a user story of the brief. It is the part of the TP1 SRS that the ten user stories need in order to work
for a real person, and it answers the professor's questions at the Sprint 1 presentation.

## Why it is needed

| Source | What it says |
|---|---|
| Professor, Sprint 1 presentation (16/12), as reported by Bruno | How do people find an AMAP? How does a person who is in two AMAPs choose one when signing in? The application should be complete for the client's need, not only the stories of the brief |
| Brief, section 1 | "Desenvolver uma plataforma que aloje múltiplas AMAP" |
| Brief v2, US10 | A visitor sees the offers of the AMAPs: the next step is to join one |
| Brief v2, US7 | "Tempo médio de permanência dos coprodutores" needs a joining date and a leaving date |
| TP1 FR-02, FR-03 | "I want to join" on the AMAP's page; the request is approved or rejected by the management; status of each person |
| TP1 FR-04 | The co-producer registers with name, email and phone |
| TP1 FR-05 | Registration requires accepting the AMAP's terms |
| TP1 FR-06 | The AMAP management assigns the roles inside its AMAP; one person may have several roles |
| TP1 FR-07 | A co-producer may belong to several AMAPs; leaving is recorded |
| Domain model D6 (professor, 02/12); TP1 defence, recommendation 6 | The producer is a farm, with **configurable roles** given to its people; consider the people who work in the field |
| T6, assumption A3 | The farm's first person has the role "Gestão"; later they create the farm's other people with the roles the farm defines |
| TP1 FR-08 | A producer applies to an AMAP or is invited by its management, which approves or rejects the application |
| TP1 NFR-04, NFR-22 | Access by role; several AMAPs with separate data |

## What exists today and what is missing

| Part | Today (`main`) | Missing |
|---|---|---|
| Creating an account | Only a script run on the server, from a file of people | A person creating their own account |
| Becoming a co-producer of an AMAP | The same script | A joining request and its approval by the AMAP management |
| Creating AMAPs and farms | The FAIR administrator's screen | Nothing for Sprint 2 (registration with documents, FR-01, stays in the backlog) |
| A person in several AMAPs | Supported by the model. A manager of several AMAPs chooses one on each screen. A co-producer sees the periods of all their AMAPs together, each with the AMAP's name | The AMAP being used is not shown clearly and is not chosen once |
| Joining and leaving dates | Not stored | Both |
| Forgotten password | Nothing: the script shows a password once, and only it can set a new one | The person asks for a new password by email |
| Roles inside an AMAP | Set by the script | The management adding a manager or accepting a co-producer on a screen |
| First manager of an AMAP, first person of a farm | Set by the script | The FAIR administrator names them when creating the AMAP or the farm (FR-06) |
| The people and roles of a farm | In the model and in the access rules (permissions: catalogue, offer, deliveries, members), but with no route or screen; the script always gives the role "Gestão" | A screen for the farm to see its people, add or remove one, and define its roles |
| A farm supplying an AMAP | The AMAP's manager picks the farm from the list and marks it active; the farm is not asked | The farm applies or is invited, and the other side accepts (FR-08) |

## Questions for the client, with the assumption used if there is no answer

| # | Question | Provisional assumption (group decision, to record in the report) |
|---|---|---|
| Q-T7-1 | Who approves a joining request? | A manager of that AMAP (FR-03 allows the management or the main producer) |
| Q-T7-2 | What is asked when creating an account? | Name, email and password; phone optional (FR-04) |
| Q-T7-3 | Must the email be confirmed before the account works? | No in Sprint 2; backlog |
| Q-T7-4 | Must the person accept the AMAP's terms when asking to join? | Yes, one checkbox with the date stored (FR-05); the documents themselves stay in the backlog (FR-39) |
| Q-T7-5 | A person in several AMAPs: do they choose the AMAP when signing in, or change inside the application? | After sign-in the application opens on the last AMAP used; the AMAP is shown at the top and can be changed there. With one AMAP there is nothing to choose |
| Q-T7-6 | Who records that a co-producer left, and when? | The AMAP management, with the leaving date; withdrawal in the middle of a period with refunds (FR-07) stays in the backlog |
| Q-T7-7 | How does a person who forgot the password get in again? | A link sent to the account's email, valid for a short time and usable once; the answer is the same whether or not the email has an account |
| Q-T7-8 | Who starts a farm's entry into an AMAP: the farm, the AMAP, or either? | Either: the farm applies or the manager invites; the other side accepts, and only then is the farm an active supplier |
| Q-T7-9 | Does a farm's application need documents (certificates) or a visit? | Not in Sprint 2: a short text on what it produces and how; documents and the visit stay in the backlog |

## Proposed acceptance criteria

| # | Criterion | Source |
|---|---|---|
| AC1 | A visitor creates an account with name, email and password; an email already used is refused | FR-04; T6 |
| AC2 | A signed-in person asks to join an AMAP, accepting its terms; the request is pending | FR-02; FR-03; FR-05 |
| AC3 | The managers of that AMAP see the pending requests and approve or reject each one | FR-03 |
| AC4 | On approval the person becomes a co-producer of that AMAP, with the joining date, and can subscribe (US4) | FR-03; brief v2 US7 |
| AC5 | The person sees the state of their request (pending, approved, rejected) | FR-03 |
| AC6 | A person who belongs to more than one AMAP sees which AMAP they are using and can change it; each screen shows only that AMAP's data | Professor (16/12); FR-07; NFR-22 |
| AC7 | A manager records that a co-producer left the AMAP, with the date; the person can no longer subscribe there | FR-07; brief v2 US7 |
| AC8 | A person without any AMAP sees how to find one (the public page of US10) instead of an empty screen | Professor (16/12) |
| AC9 | A person who forgot the password asks for a link by email and sets a new password with it; the link works once and expires; the open sessions of that person end | Bruno (26/12): basic for any account; TP1 NFR-04 |
| AC10 | When creating an AMAP, the FAIR administrator names its first manager by email; a person without an account receives a link to create one | FR-06 |
| AC11 | When creating a farm, the FAIR administrator names its first person the same way; that person gets the farm's management role (T6) | FR-06; D6 |
| AC12 | A manager adds another manager to their AMAP, and a farm's person with the members permission adds another person to the farm | FR-06 |
| AC13 | A farm applies to supply an AMAP, saying what it produces and how; the AMAP's managers approve or reject | FR-08 |
| AC14 | A manager invites a farm to supply the AMAP; the farm accepts or declines. In both cases the farm becomes an active supplier only after the acceptance | FR-08 |
| AC15 | A farm's person with the members permission sees the farm's people and the roles of each | D6; T6 A3 |
| AC16 | That person creates a role for the farm by choosing its permissions (catalogue, offer, deliveries, members), and changes or deletes a role no one has | D6 |
| AC17 | That person changes the roles of a farm's person or removes the person from the farm; the farm always keeps at least one person with the members permission | D6; NFR-04 |

## Proposed slices

| Slice | Content |
|---|---|
| MVP (Sprint 2) | AC1 to AC17 |
| MVI1 | Waiting list and maximum capacity (FR-03, FR-14); the management invites a person by email |
| MVI2 | Trial deliveries (FR-03); documents and the farm visit in a producer's application (FR-08); an AMAP registers itself with documents (FR-01) |
| Backlog | Consents and data rights (FR-05); withdrawal with refunds (FR-07); an AMAP leaving the platform (FR-10) |

## Impact to agree with the group

- **Domain model:** a joining request with its state; joining and leaving dates on the co-producer; a state on the link between a farm and an AMAP (applied, invited, active, inactive) (Bruno).
- **US2 (Liane):** the manager's list of farms changes from "pick and activate" to "invite, or answer an application".
- **Access rules (T6, Bruno):** creating an account and asking for a password link are public routes; requests are read only by the AMAP's managers.
- **Shared layout (`src/ui`):** where the current AMAP is shown and changed.
- **Report:** these are not user stories of the brief, so they belong in section 3 (backlog and story map, Jakub) and
  in the process diagrams of section 6 ("autorizações e notificações").

## Implementation (hpserver agent, Claude Code, 27/12) — part 1: AC1 to AC9

Not reviewed yet by the owner. Every point marked **provisional** follows the assumption of the question table above,
because the client has not answered yet (D7 of the Sprint 2 plan).

### What each criterion does now

| AC | Where | Tests |
|---|---|---|
| AC1 | `POST /api/people` (public) creates the Person (name, email, password; phone optional, **provisional** Q-T7-2) and signs them in (201 + session cookie). Same email in any case → 409 `EMAIL_TAKEN`. No email confirmation (**provisional** Q-T7-3). Screen: "Criar conta" on the sign-in page | `tests/joining.test.ts` "T7 AC1" (4) |
| AC2 | `POST /api/amaps/:amapId/joining-requests` `{ acceptTerms: true }` → 201, status `PENDING`. Without the terms → 422 `TERMS_NOT_ACCEPTED`; a second pending one → 409 `REQUEST_PENDING` (also a partial unique index in PostgreSQL); already a member → 409 `ALREADY_MEMBER`. The terms are one checkbox with the moment stored (`termsAcceptedAt`, **provisional** Q-T7-4). Screen: `/join` "Aderir a uma AMAP" | "T7 AC2 to AC5" |
| AC3 | `GET /api/amaps/:amapId/joining-requests?status=PENDING` and `PATCH …/:requestId` `{ status: APPROVED or REJECTED }`, only for the managers of that AMAP (**provisional** Q-T7-1). A request is decided once (409 `ALREADY_DECIDED`, also safe when two managers click at once). Screen: `/members` "Coprodutores" (manager menu) | "T7 AC2 to AC5" |
| AC4 | On approval the person becomes a CoProducer of the AMAP with `joinedOn` = that day (Lisbon) and passes the US4 subscription rule | "AC4, AC5" |
| AC5 | `GET /api/me/joining-requests`: the person's requests with their state. Screen: "Os meus pedidos" on `/join` | "AC3, AC5", "AC4, AC5" |
| AC6 | Frontend only (**provisional** Q-T7-5): the AMAP in use is the last one chosen in this browser (`localStorage`), or the one a link names with `?amap=`; it is shown at the top of every page and changed there when the person has more than one. App passes the screens a "who am I" narrowed to that AMAP, so the existing screens (US2 to US7) show one AMAP at a time without changes, and the manager / co-producer screens follow the person's role **in that AMAP** | `src/session/currentAmap.test.ts` (3), `src/session/screens.test.ts` "T7 AC6" (2) |
| AC7 | `GET /api/amaps/:amapId/co-producers` (current and past, with `joinedOn` and `leftOn`) and `PATCH …/:coProducerId` `{ leftOn }`, managers only (**provisional** Q-T7-6). The date cannot be after today nor before joining. From then on the person is not a co-producer of that AMAP: not in `/api/me`, refused by the US4 routes (`rolesOf` and `findCoProducer` skip them) | "T7 AC7" (4) |
| AC8 | A person with no AMAP (and no screen of another role) lands on `/join`: the AMAPs of the platform with "Pedir adesão", instead of the old "Sem acesso" page. The public page of US10 does not exist yet; when it does it should link to `/join` | `src/session/screens.test.ts` "T7 AC8" (2) |
| AC9 | `POST /api/password-reset-requests` `{ email }` → always 202 (also when the email has no account or cannot be sent); the email (console in development, SMTP in production) has a link `APP_URL/password-reset?token=…` valid for **one hour** (**provisional** Q-T7-7). `POST /api/password-resets` `{ token, password }` → 204; the link works once, every other link of the person stops working, and all the person's sessions end. Screens: "Esqueci-me da palavra-passe" and the `/password-reset` page | "T7 AC9" (5) |

Tests: backend 307 (288 before + 19 in `tests/joining.test.ts`), frontend 13 (6 before + 7 in the two new test files). Backend
and frontend build. Also checked by hand against PostgreSQL (`fairamap_t7` dev database, the Prisma repositories):
account, request, approval, leaving, password link (202 / 204 / old session 401 / link reused 422).

### Domain model: proposal for Bruno (owner of the model; `docs/tp2/diagrams/domainModel/` not changed)

- **JoiningRequest** (new): Person 1 — * JoiningRequest * — 1 AMAP; `status` PENDING / APPROVED / REJECTED,
  `termsAcceptedAt`, `requestedAt`, `decidedAt`, decided by a Person (an AMAPManager of that AMAP).
- **CoProducer**: `joinedOn` and `leftOn` (CalendarDate); a CoProducer with `leftOn` is history, not a member.
- **Person**: optional `phone` (FR-04).
- **PasswordResetToken** (technical, not in the domain model): only the SHA-256 of the token is stored, like Session.

### Files changed

- Backend: `prisma/schema.prisma`; migrations `20261226234950_t7_accounts_and_joining` and
  `20261227000041_t7_joining_review` (who decided is a Person; one pending request per person and AMAP; the co-producers
  created before T7 get the day of their first subscription as `joinedOn`, otherwise the day of the migration);
  `src/domain/access.ts` (account, password link, co-producers and leaving), `src/domain/joiningRequest.ts` (new),
  `src/repositories/{inMemory,prisma}AccessRepository.ts`, `src/repositories/{inMemory,prisma}JoiningRequestRepository.ts`
  (new), `src/routes/joining.ts` (new), `src/routes/sessions.ts` (`POST /people`), `src/access/policy.ts` (public routes
  and the T7 rules), `src/app.ts`, `src/server.ts` (warns when `APP_URL` is missing); `tests/joining.test.ts` (new).
- Frontend: `src/App.tsx`, `src/session/{Login.tsx, api.ts, messages.ts, session.css}`, `src/session/currentAmap.ts` and
  `screens.ts` (new, with tests), `src/members/` (new: `Join.tsx`, `Members.tsx`, `api.ts`, `messages.ts`, `members.css`),
  `src/ui/index.tsx` (menu items "Coprodutores" and "Aderir a uma AMAP", the AMAP in use at the top of the page,
  `only` to show some menu items), `src/ui/shellSession.ts`, `src/ui/ui.css`.
- Code of other stories touched: T6 (access rules, sign-in screen, the "Sem acesso" page replaced by `/join`);
  US4 (`findCoProducer` no longer returns a co-producer who left, as AC7 requires). The US2 to US7 screens are not
  changed: AC6 narrows what they receive.

### Code review (`bmad-code-review`, 4 reviewers, 27/12)

Fixed: earlier password links now stop working after a reset; the password link answer no longer depends on the
email (not awaited, a sending error only logged); a second pending request sent at the same moment is refused by the
database; two managers recording a leaving at once; `addCoProducer` stays idempotent under a race; who decided is a
foreign key; the joining date of the existing co-producers is backfilled; creating an account in a browser with an
open session ends that session; clearer error codes (`INVALID_EMAIL` / `INVALID_PHONE` for non-text values); a manager
who is not a co-producer of their AMAP can ask to join it; a person who is not a co-producer sees only "Aderir" in the
menu; `?amap=` links make that AMAP the one in use (instead of showing another AMAP under the label); the password page
without a token says so at once and takes the token out of the address; request dates shown in Lisbon time; the leaving
dialog says what really happens; tests added for AC6 and AC8 (`screens.ts`), a person in two AMAPs who leaves one, and
the Braga manager reading Porto's co-producers.

### Open decisions for the owner

1. **Joining again** (provisional): one CoProducer per person and AMAP, so when a person who left is approved again the
   dates of the earlier stay are replaced. US7's "average time co-producers stay" would want each stay. Options: keep
   it (simple), or one row per stay (US4 subscriptions point to the CoProducer: bigger change).
2. **A co-producer who left** loses the co-producer screens of that AMAP at once, including seeing and paying
   subscriptions already made (the backend refuses them). Should they still see and pay what they owe?
3. **A manager deciding their own request** to be a co-producer of the AMAP they manage is allowed. Keep, or require
   another manager?
4. **No rate limit** on the public routes (`POST /people`, `POST /password-reset-requests`): a script can create
   accounts or send many emails. Backlog item, or a simple limit per address now?
5. **Approving and becoming a co-producer** (and using a link and setting the password) are two writes, not one
   transaction: a database failure between them would leave an approved request without a membership. Rare; accept?
6. The joining date of the co-producers created before T7 is an approximation (first subscription, otherwise the day
   of the migration).
7. The AMAP in use is kept per browser (`localStorage`), not on the server: another device opens on the first AMAP.
8. AC8 lands on an in-app list of AMAPs; the public page by region is US10's.

## Implementation (hpserver agent, Claude Code, 27/12) — part 2: AC10 to AC17

Not reviewed yet by the owner. Points marked **provisional** follow an assumption of the question table, or a new one
listed under "Open decisions (part 2)".

### What each criterion does now

| AC | Where | Tests (`tests/people.test.ts` unless said) |
|---|---|---|
| AC10 | `POST /api/amaps/:amapId/managers` `{ email, name? }` (FAIR or a manager of that AMAP) → 201 `{ person, invited }`; `GET …/managers`. With an account: that person becomes a manager. Without one: `name` is required (422 `NAME_REQUIRED`), the account is created with a random password and an email with a link to choose it is sent **after** the person is linked (the AC9 link, valid **7 days**, provisional). 409 `ALREADY_MANAGER`. Screen: FAIR's "Nova AMAP" asks for the first manager's email and name; each AMAP card shows its managers and has "Nomear gestor". If naming fails after the AMAP is created, the "Nomear gestor" dialog opens with the error (no second AMAP) | "T7 AC10" (4) |
| AC11 | `POST /api/producers/:producerId/members` `{ email, name? }` by FAIR: the person gets the farm's management role "Gestão" with every permission (T6 assumption A3), created the first time. Screen: FAIR's "Nova quinta" asks for the first person; each farm card shows its people and has "Nomear pessoa" | "T7 AC11" (2) |
| AC12 | Managers: as AC10, on the "Coprodutores" page (card "Gestores da AMAP"). Farm: the same route with `roleIds` (the farm's roles, at least one) by a farm's person with MEMBERS; create-only, so a second request at the same moment gets 409 `ALREADY_FARM_MEMBER` instead of replacing the roles. Screen: `/farm-people` "Pessoas e papéis" → "Adicionar pessoa" | "T7 AC12" (2) |
| AC13 | Farm side `PUT /api/producers/:producerId/amaps/:amapId` `{ status: APPLIED, application }` (its people with MEMBERS, **provisional**): a text of 1 to 1000 characters on what it produces and how (Q-T7-9 provisional); sending it again while unanswered corrects the text. AMAP side `PUT /api/amaps/:amapId/producers/:producerId` `{ status: ACTIVE }` approves; `DELETE` on either side rejects or withdraws (the link is removed, **provisional**). Screens: `/farm-amaps` "AMAP da quinta" (apply, withdraw); the "Produtores da AMAP" card of US2 shows the application text with "Aceitar" / "Recusar" | "T7 AC13, AC14" (8) |
| AC14 | AMAP side `{ status: INVITED }` invites (201); the farm accepts with `{ status: ACTIVE }` or declines with `DELETE`. Only `ACTIVE` counts as a supplier (opening emails of US2, offers of US3, subscriptions of US4): an invited farm gets 403 `NOT_AN_AMAP_SUPPLIER`. Each side may only make its own changes (409 `INVALID_SUPPLY_CHANGE`); every write is conditional on the status read before, so the two sides cannot overwrite each other. An accepted farm cannot be removed, only made inactive (409 `SUPPLY_NOT_PENDING`). Screens: "Convidar produtor" (US2 card) and "Aceitar" / "Recusar" on `/farm-amaps` | as AC13 |
| AC15 | `GET /api/producers/:producerId/members` (people with their roles and permissions; also FAIR) and `GET …/farm-roles` (roles with permissions and how many people have each; only the farm). Screen: `/farm-people` | "AC15" (2) |
| AC16 | `POST/PUT/DELETE /api/producers/:producerId/farm-roles[/:roleId]` `{ name, permissions }`: name 1 to 60 characters, unique in the farm (409 `ROLE_NAME_TAKEN`, also on rename); at least one known permission (422 `INVALID_PERMISSIONS`); a role someone has cannot be deleted (409 `ROLE_IN_USE`). The role "Gestão" cannot be changed or deleted, and its name is kept for it (409 `MANAGEMENT_ROLE_FIXED`, **provisional**) | "AC16" (3) |
| AC17 | `PUT /api/producers/:producerId/members/:memberId` `{ roleIds }` and `DELETE …`. Refused with 409 `LAST_MEMBERS_PERSON` when no one in the farm would keep MEMBERS (also when a role loses MEMBERS). The person loses the farm's permissions at once (their account stays). A change to one's own place reloads the app | "AC17" (3) |

Also: `tests/access.test.ts`, `supply.test.ts`, `periodOffer.test.ts`, `subscription.test.ts`, `delivery.test.ts` and
`email.test.ts` set up their suppliers with an invitation and its acceptance (`tests/activeSupply.ts`), and
`src/session/screens.test.ts` "T7 AC12, AC13 to AC17" (2) checks that only a farm's people with MEMBERS open the two
farm screens.

Tests: backend 331 (307 after part 1 + 24 in `tests/people.test.ts`), frontend 15 (13 + 2). Backend and frontend
build. Also checked by hand against PostgreSQL (`fairamap_t7`, the Prisma repositories): naming a manager (invited),
the first farm person with "Gestão", duplicate role name, removing the last MEMBERS person refused, application,
rejection, invitation and acceptance.

### Domain model: proposal for Bruno (part 2; `docs/tp2/diagrams/domainModel/` not changed)

- **Supply** (Producer "supplies" AMAP): `status` SupplyStatus = APPLIED / INVITED / ACTIVE / INACTIVE instead of
  `active`, and `application` (text) when the farm applied. A rejected application or a declined invitation removes
  the link (provisional; joining requests keep REJECTED instead).
- **FarmRole**: the role "Gestão" is fixed (every permission); others are defined by the farm.

### Files changed (part 2)

- Backend: `prisma/schema.prisma` (SupplyStatus, Supply.status and application); migration
  `20261227001538_t7_supply_status` (links made before T7: active → ACTIVE, inactive → INACTIVE; the `active` column is
  dropped); `src/domain/supply.ts` (rewritten: the two sides and their changes), `src/domain/people.ts` (new:
  PeopleService), `src/domain/access.ts` (`personToName`, the invitation link, new repository methods),
  `src/domain/periodOffer.ts`, `src/domain/subscription.ts`, `src/notifications/supplyProducerDirectory.ts` (ACTIVE
  instead of `active`), `src/repositories/{inMemory,prisma}{Access,Supply}Repository.ts`, `src/routes/people.ts` (new),
  `src/routes/supplies.ts`, `src/access/policy.ts`, `src/app.ts`, `src/server.ts`; tests `tests/people.test.ts` and
  `tests/activeSupply.ts` (new), and the six test files above.
- Frontend: `src/farm/` (new: `FarmPeople.tsx`, `FarmAmaps.tsx`, `api.ts`, `messages.ts`, `farm.css`),
  `src/members/NamePersonForm.tsx` (new), `src/members/{Members.tsx, api.ts, messages.ts}`,
  `src/admin/{Admin.tsx, messages.ts, admin.css}`, `src/subscriptionPeriods/{AmapProducers.tsx, api.ts, addSupplier.ts,
  addSupplier.test.ts, messages.ts}`, `src/session/{screens.ts, screens.test.ts}`, `src/App.tsx`, `src/ui/index.tsx`
  (menu items "AMAP da quinta" and "Pessoas e papéis").
- Code of other stories touched: **US2 (Liane)**: the "Produtores da AMAP" card now invites a farm and answers
  applications (as this story's "Impact" section said), `addSupplier` invites instead of linking as active, the API
  returns `status` and `application` next to `active`; **US3, US4, US6**: "active supplier" now means status ACTIVE
  (same behaviour); **T6**: access rules for the new routes; the FAIR screen.

### Code review (`bmad-code-review`, 4 reviewers, 27/12)

Fixed: the two sides of a farm–AMAP link could overwrite each other (writes are now conditional on the status read;
removing deletes only an application or invitation); correcting an application's text was silently ignored; the
management role "Gestão" could be renamed or weakened (it is now fixed and its name reserved); two requests adding
the same person to a farm could replace the roles (create-only now); the invitation email was sent before the naming
succeeded; changing a role deleted at the same moment gave a 500; the manager's screen had no texts for the new error
codes and now reloads after a 409; the FAIR farm cards showed applications and invitations as "inativa"; removing a
person used `window.confirm` (now the base Modal); a person who changes their own roles is not left on a screen they
can no longer use; tests added for the 7-day invitation link, withdrawing an application or an invitation, correcting
the text, the manager reactivating an accepted farm, renaming onto a taken name, and the conditional writes.

### Open decisions for the owner (part 2)

9. **Who acts for the farm** in its link with an AMAP: its people with MEMBERS (provisional). Could be OFFER, or a new
   permission.
10. **A rejected application or a declined invitation** removes the link: the farm sees the AMAP disappear from its
    list, and nothing is kept. Keep a REJECTED / DECLINED state, like joining requests?
11. **The farm cannot stop supplying** an AMAP itself (only the AMAP makes it inactive), and an inactive link has no
    action on the farm's screen. The manager can make an inactive farm active again without asking the farm
    (including links made before T7, which the farm never accepted; the migration made the active ones ACTIVE).
12. **A manager who invited a farm can change its contact email** before the farm accepts (`farmContact` rule; it was
    already so before T7, when the manager linked any farm alone, and US2's `addSupplier` relies on it). Require the
    farm's acceptance first?
13. **No notification** to the other side when a farm applies or is invited, nor to a person with an account who is
    named (they see it on their screens). Left for T8 (notifications).
14. **No way to remove an AMAP manager** (AC12 only adds). FAIR may also name more people after the first (AC10, AC11
    say "first").
15. **"At least one person with MEMBERS"** is checked, then written, without a lock: two people removing each other
    at the same moment could both pass. Rare; accept, or a transaction per farm?
16. **Invitation link valid 7 days**; when it expires the person uses "Esqueci-me da palavra-passe".
17. The producer menu shows "AMAP da quinta" and "Pessoas e papéis" to every farm person (like the other farm items);
    without MEMBERS the address opens their first screen.
18. `GET /api/amaps/:amapId/producers` (with the application texts) is readable by any signed-in person, like the
    other reads of Sprint 1.

## Review (31/12, branch `t7-review`): decisions of the story owner

The client has not answered; these replace the open decisions 14 above and the related provisional behaviour.

| # | Decision | Acceptance / tests |
|---|---|---|
| D1 | A co-producer who left still sees and pays their subscriptions (card included); subscribing, changing, cancelling and exclusions are refused | `tests/subscription.test.ts` "T7 review"; `src/session/screens.test.ts` |
| D2 | A manager may approve their own joining request (unchanged) | — |
| D3 | Rejecting a farm needs a reason (1 to 500 characters), kept with the rejection and sent to whoever applied. Farm on the platform: `PUT /amaps/:amapId/producers/:producerId` `{ status: REJECTED, reason }`; the link stays as `REJECTED` (visible to the AMAP's managers and the farm only) and the farm may apply or be invited again. New farm: `PATCH …/farm-applications/:id` `{ status: REJECTED, reason }` | `tests/people.test.ts` AC13; `tests/farmApplication.test.ts` |
| D4 | A farm cannot leave an AMAP by itself (unchanged, backlog) | — |
| D5 | The first manager FAIR names is the official one; only they remove managers, and only those they added (`DELETE /amaps/:amapId/managers/:personId`). FAIR makes a manager official when the AMAP has none | `tests/people.test.ts` "T7 review" |
| Fix | A new farm's application cannot be approved if the applicant left the AMAP (409 `APPLICANT_LEFT`) | `tests/farmApplication.test.ts` |

Database: migration `20261231000000_t7_review`. Existing AMAPs with one manager get that one as official.

Domain model, proposal for Bruno: `Supply` status `REJECTED` with reason and date; reason on the farm application;
`AMAPManager` with who added them and whether they are the official one.

## Review test (Claude Code, asked by Liane as reviewer, 31/12)

Tests run by the AI agent and followed by Liane, who saw the results: first the version of `develop`,
then Leonor's changes of 31/12 (`t7-review` and `ui-review`). Liane then tried the main steps herself (last part).

### First test: version of `develop`

Branch `us10-review` (the code of `develop`,
`12022dd`), on a local copy of the data with every migration applied. The main steps were done on the screens; the
invitations, the naming of managers and first farm people, and several refusals were checked with direct requests to
the API.

**Result:** AC1 to AC17 work; no serious error found.

| AC | Checked |
|---|---|
| AC1 to AC5 | New account; used email refused (also in capitals); request without the terms refused; second pending request refused; one request approved, one rejected; both people were notified and see the state |
| AC6, AC8 | A person in two AMAPs changes between them and "Início" follows; a person without an AMAP lands on `/join` |
| AC7 | Leaving recorded; a date in the future or before joining is refused; the person can no longer subscribe there |
| AC9 | Same answer for an unknown email; short password refused; the link works once and older links stop; open sessions end |
| AC10 to AC12 | First manager without an account, who then chose a password and approved a request; first person of a farm; a person added to a farm with a role |
| AC13, AC14 | Application rejected; invitation accepted and declined; the manager cannot accept for the farm. Also the application of a farm not on the platform yet (FR-08), approved |
| AC15 to AC17 | Roles created; a role without permissions refused; a role in use cannot be deleted; the last person with MEMBERS cannot be removed; a person with only DELIVERIES cannot read the farm's people |

### Findings of the first test

1. **Phone, `/members`:** at 375 px wide the manager has to scroll the table sideways to find "Aprovar" and "Recusar".
   The most important one.
2. **Role names (AC16):** a farm can have "Entregador" and "entregador" as two roles (farm names already ignore case).
3. **Phone, English:** at 375 px wide the name "FAIR-AMAP" touches the "Menu" button in the top bar.
4. **English:** the role "Gestão" is shown in Portuguese.

**Not checked:** real email delivery, a real phone (only the screen size was simulated), the expiry of the password
link after one hour.

### Second test: `t7-review` (`cc8730d`) and `ui-review` (`93a617b`) together

Both branches merged in a separate local copy, with the new migration applied. All automated tests pass (452 backend,
58 frontend) and both parts build. The rules were checked mostly with direct requests to the API; the new screens in
the browser, also at 375 px wide.

**Result:** the changes work; no serious error found.

| Change | Checked |
|---|---|
| Farm rejected by an AMAP | Refused without a reason; the application is kept and the farm sees the reason; the farm can apply again. Same for a farm not on the platform yet; if its applicant has left, it can no longer be approved |
| Official manager | Can add managers and remove only those they added, who lose access at once; an added manager cannot remove the official one |
| Person who left the AMAP | Still sees the subscriptions and the payment plan; cannot subscribe, change or cancel |
| New screens | Forms open in the page, errors appear under the fields in PT and EN, new "Início" for manager, co-producer and farm |

**Still to fix:**

| # | Branch | Finding |
|---|---|---|
| 1 | `t7-review` | A person who left still sees "Subscrever" in the menu; it only opens "As minhas subscrições". `menuGroups` ignores `only` when the session has roles |
| 2 | `t7-review` | Role names that differ only in capitals (finding 2 above): code unchanged, not tested again |
| 3 | `ui-review` | "Início" in Portuguese shows "1 dozen": `Overview.tsx` prints the unit without translating it |
| 4 | `ui-review` | Closing a form goes back to the top of the page: `Modal` saves the scroll position after the page is already hidden |
| 5 | `ui-review` | Phone, `/members`: "Aprovar" and "Recusar" still need sideways scrolling (finding 1 above). The most important one |
| 6 | `ui-review` | Phone, English: "FAIR-AMAP" still overlaps the "Menu" button (finding 3 above) |
| 7 | either | English: the role "Gestão" in Portuguese (finding 4 above): code unchanged, not tested again |
| 8 | `t7-review` | After rejecting a farm that is not on the platform yet, the manager no longer sees it (found by Liane, below). Suggestion, not asked by AC13 |
| 9 | `t7-review` | A manager named by FAIR or by another manager cannot be removed by anyone (raised by Liane, below) |
| 10 | `t7-review` | Removing a manager: no confirmation is asked and no message is seen (found by Liane, below) |

The two branches conflict only in `docs/tp2/ai-usage-log.md`: keep everybody's lines.

**Not checked:** real email delivery, a real phone. The card payment was tried later, by Liane (below).

### Test by Liane (31/12)

Done by Liane in her own browser, signed in as the manager of AMAP Porto and then as Luisa Marques, on the same
copy as the second test.

| Step | Result |
|---|---|
| Reject the new farm "Quinta do Mel" without a reason | Refused, with "Preencha este campo." under the field |
| Reject it with a reason | Rejected; the reason and the date are in the database |
| Approve the joining request of Sofia Araújo | Approved; she is now a co-producer of the AMAP and still belongs to the farm BioGoods |
| Name Rui Costa (has an account) as manager, by email only | Named; the official manager sees "Despromover" next to Rui, but not next to Daniel, named by FAIR |
| Remove Rui ("Despromover") | Removed at once from the list and from the database |
| Sign in as Luisa Marques, who left the AMAP, and open "As minhas subscrições" | Notice "Saiu desta AMAP…"; both subscriptions, the amounts paid and due and the payment plan are shown; no buttons to change or cancel |
| Choose "Subscrever" in the menu as Luisa | The page reloads and opens "As minhas subscrições": confirms finding 1 |

**Found by Liane (finding 8):** the rejected farm disappears from the manager's screen. The rejection is saved, but
"Pedidos de quintas novas" lists only pending requests, so the manager cannot see that a farm was rejected before, or
why. A rejected farm that is already on the platform stays in the list as "Recusada" with the reason; a new farm could
be shown the same way.

**Raised by Liane (finding 9):** the official manager removes only the managers they added (D5 of the T7 review), so
those named by FAIR or by another manager stay for good. Liane's choice: the official manager can remove every other
manager of the AMAP, whoever named them; the other managers still cannot remove anyone. To be confirmed by the group;
made in `t7-fixes` (below), where it replaces D5.

**Found by Liane (finding 10):** one click on "Despromover" removes the manager without asking for confirmation, and no
message appears. In the code the message is shown at the top of the page, while the managers are at the bottom, so it
is most likely out of sight. The removal also leaves no record: the row is deleted. No requirement asks for that
history (NFR-07 covers orders, deliveries and payments), so it is only a possible backlog item.

**Payment after leaving:** card payments were off at first, so no payment button was shown. With Stripe in test mode
(test card), Luisa paid instalment 2 of BioGoods (16,50 €) after having left the AMAP: "Pagamento de 16,50 € registado",
paid 33,00 €, still to pay 66,00 €, and the next payment moved to 12/03/2027.

## Corrections after the review (31/12, branch `t7-fixes`)

Branch from `us10-review` with `t7-review` and `ui-review` merged in. Made by Claude Code for Liane; to be reviewed by
Leonor before going into `develop`. No new migration.

| Finding | Correction | Checked |
|---|---|---|
| 1. "Subscrever" for who left | `canOpenPath` (`session/screens.ts`) hides it in the menu of every screen | `screens.test.ts`; browser |
| 2. Roles that differ only in capitals | 409 `ROLE_NAME_TAKEN` when creating or renaming; a role may change the capitals of its own name | `people.test.ts` |
| 3. "1 dozen" in Portuguese | `Overview.tsx` uses the translated quantity of US8 | Browser, PT and EN |
| 4. Back to the top after a form | `Modal` keeps the place where the person was | Browser, 375 px |
| 5. "Aprovar" and "Recusar" hidden on a phone | `Table` with `stack`: on a phone each row is a block with its buttons below (`/members` and `/farms`) | Browser, 375 px |
| 6. "FAIR-AMAP" under "Menu" | Smaller logo and name on a phone | Browser, 375 px, EN |
| 7. "Gestão" in English | Shown as "Management" (the stored name does not change) | Browser |
| 8. Rejected new farm not seen | `GET /amaps/:amapId/farm-applications?status=REJECTED`; list "Recusados" with the date and the reason | `farmApplication.test.ts`; browser |
| 9. Managers nobody could remove | The official manager removes any other manager, whoever named them; not themselves (403 `OFFICIAL_MANAGER_STAYS`). **To be confirmed by the group** | `people.test.ts`; browser |
| 10. Removing a manager | Asks for confirmation; messages appear over the bottom of the window (`Toast`), also in "Pessoas e papéis" and "Aderir a uma AMAP" | Browser |
| Small points | Managers' emails aligned; "Nome (só se a pessoa ainda não tiver conta)" | Browser |

All automated tests pass (453 backend, 59 frontend) and both parts build. Not checked: a real phone.
