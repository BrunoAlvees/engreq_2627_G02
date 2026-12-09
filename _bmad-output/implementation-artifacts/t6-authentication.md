# T6: authentication and roles

**Status:** done in branch `t6-authentication` (09/12, Bruno; the task was João's, taken over with his knowledge).
Not reviewed by another member yet (D9).

## Sources

- TP1 NFR-04: access requires authentication; each role only accesses what it needs. NFR-05: HTTPS (done by the
  server, Cloudflare tunnel).
- Domain model TP2: a Person acts as FAIRAdministrator, AMAPManager (manages one AMAP), CoProducer (member of one AMAP)
  or FarmMember (works in one Producer, with the FarmRoles the farm defines, D6).
- Sprint 1 plan, T6: needed for the authorisations in the activity diagrams (report section 6).

## Decisions (Bruno, 09/12)

| # | Decision | Why |
|---|---|---|
| A1 | No sign-up in Sprint 1: accounts come from a script and a JSON file that is never committed | No user story asks for sign-up; the repository is public, so no emails or passwords in it. Sign-up, invitations and role management (FR-06) are backlog |
| A2 | Session: random token in an httpOnly, SameSite=Lax cookie; only its SHA-256 is stored (table `Session`, 7 days); passwords hashed with scrypt (Node's own `crypto`) | No new library (brief: free technologies); signing out really ends the session, unlike a JWT |
| A3 | Domain model open question 3 (FarmRole permissions): permissions CATALOGUE (US1), OFFER (US3), DELIVERIES (US6), MEMBERS (farm's people). A farm's first person gets the FarmRole "Gestão" with all of them; later they create the farm's other people with the roles the farm defines | Bruno's answer; matches D6 (each farm defines its own FarmRoles) |
| A4 | All the rules in one file, `backend/src/access/policy.ts`, checked before the routes; a change with no rule is refused | One place to read and to keep in step with the activity diagrams; a new route (US4 to US7) cannot be left open by mistake |
| A5 | Reading needs a session but Sprint 1 does not hide data between signed-in people yet | Reads are needed across roles (co-producers read offers in US4); restricting reads per role (NFR-04 in full) is backlog |
| A6 | The tests of US1 to US3 and P6 use `tests/openAccess.ts` (everyone may do everything); `tests/access.test.ts` checks the rules | Those tests keep testing their story; production always uses the real AccessService |
| A7 | For the pilot and the demo, the accounts file may give one simple password to everyone and short emails | Bruno, 09/12: quick to type in the demo. The password is only in the file on the server, never in the repository; to change after the Sprint Review |

## Rules (who may change what)

| Change | Who |
|---|---|
| Create AMAPs and farms | FAIR administrator |
| A farm's catalogue (US1): products, simple offers, baskets; product families and types | FarmMembers of that farm with CATALOGUE (families/types: any farm with CATALOGUE, or FAIR) |
| A farm's period offers (US3) | FarmMembers of that farm with OFFER |
| An AMAP's periods, delivery dates, opening (US2) and producers (P6) | AMAPManagers of that AMAP |
| A farm's contact email | The farm (MEMBERS), a manager of an AMAP the farm supplies, or FAIR |
| Anything else that changes data | Nobody until a rule is added |

## API

- `POST /api/sessions` `{ email, password }` → 201 with the person and roles, sets the cookie; 401 `INVALID_CREDENTIALS`
  (same answer for unknown email and wrong password).
- `DELETE /api/sessions/current` → 204. `GET /api/me` → the person and roles, or 401.
- Without a session every other call except `/api/health` is 401 `UNAUTHENTICATED`; a call the rules refuse is 403
  `FORBIDDEN`.

## Screens

- Sign-in screen (PT/EN) before anything else; "Sair" in the side menu.
- The FAIR administrator opens on `/admin` ("Administração FAIR"): the AMAPs and farms on the platform, with forms to
  create them (added 09/12 after Bruno signed in as admin on the live site and landed on the catalogue).
- Each screen only offers the person's own farms or AMAPs and opens them directly when there is one; FAIR's forms to
  add AMAPs and farms only show to FAIR. A co-producer sees a placeholder page until US4.

### FAIR screen redesign (Bruno, 09/12)

- AMAPs and farms as cards: each AMAP shows its active farms, its number of periods and the last period's status;
  each farm shows its photo (or initial), its contact email and the AMAPs it supplies (inactive ones marked).
- "Nova AMAP" and "Nova quinta" in the page header open a modal; "Editar" on a farm opens it with name, email and photo.
- New attribute `Producer.photoUrl` (optional; an uploaded photo or an http(s) address, as product photos). It is an
  attribute, not a class or association, so the domain model diagram does not change. Migration
  `20261210100000_producer_photo`; `PATCH /api/producers/{id}` accepts it (same access rule as the email). Test in
  `tests/supply.test.ts`.

## Not done (backlog)

- Screens for a farm's "Gestão" person to create FarmRoles and the farm's people (A3, next step).
- Sign-up / invitations, password change and reset, role management by AMAP management (FR-06).
- Limit on failed sign-in attempts; restricting reads per role (A5).
- US4 (Jakub) must add its rules in `policy.ts` and can use `CoProducer` (membership only).

## Files changed

- Backend: `prisma/schema.prisma` and `migrations/20261209180000_t6_authentication/`; `src/domain/access.ts`,
  `src/access/policy.ts`, `src/access/cookies.ts`, `src/routes/sessions.ts`, `src/repositories/inMemoryAccessRepository.ts`,
  `prismaAccessRepository.ts`, `src/scripts/createAccounts.ts`, `accounts.example.json`, `package.json`
  (`accounts:create`); changed `src/app.ts`, `src/server.ts`, `src/domain/types.ts` (401 in DomainError).
- Tests: `tests/access.test.ts` (14 new), `tests/openAccess.ts`; one line in `catalogue`, `subscriptionPeriod`,
  `periodOffer` and `supply` tests (130 passing).
- Frontend: `src/session/` (api, context, sign-in screen, texts, css), `src/App.tsx`, `src/ui/shellSession.ts`,
  `src/ui/index.tsx` and `ui.css` (sign-out); `Catalogue.tsx`, `PeriodOffer.tsx`, `SubscriptionPeriods.tsx` and their
  texts (own farms/AMAPs only, 401/403 messages), `catalogue/api.ts` (`amapsOf`).
- `app/.gitignore` (`accounts.json`), `app/README.md` (accounts).

- 09/12 (Bruno, FAIR screen): `app/frontend/src/admin/` (`Admin.tsx`, `admin.css`, `messages.ts`); `subscriptionPeriods/api.ts`; backend `domain/types.ts`, `domain/catalogue.ts`, `repositories/prismaCatalogueRepository.ts`, `prisma/schema.prisma`, migration `20261210100000_producer_photo`, `tests/supply.test.ts`

## Verification

130 backend tests pass; frontend builds. In the browser (local database): wrong password message; the AMAP Porto
manager sees only AMAP Porto and is sent back to periods from the catalogue; Sofia sees only BioGoods, and only AMAP
Porto on the offer screen; Luisa gets the co-producer page; "Sair" returns to sign-in. Account script run twice on the
local database (second run only updates roles).
