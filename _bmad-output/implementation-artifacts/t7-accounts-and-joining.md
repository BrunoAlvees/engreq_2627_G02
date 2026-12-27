# T7: accounts, joining an AMAP and people in several AMAPs

**Owner:** to assign at Sprint 2 planning · **Sprint:** 2 · **Due:** 03/01/2027
**Status:** in-progress: AC1 to AC9 implemented on branch `t7-accounts-and-joining` (hpserver agent, 27/12), not reviewed
yet by the owner; AC10 to AC17 in the next run. Acceptance criteria are still the 26/12 **proposals** (see "Implementation" below).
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

### Not done yet (next run)

AC10 to AC17: the FAIR administrator naming the first manager / first farm person; a manager adding another manager;
a farm's people and roles; a farm applying to or being invited by an AMAP (FR-08).
