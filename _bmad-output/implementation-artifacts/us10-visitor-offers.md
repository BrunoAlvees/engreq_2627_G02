# US10: a visitor sees the producers' offer in the active AMAPs of their region

**Owner:** to assign at Sprint 2 planning · **Sprint:** 2 · **Due:** 03/01/2027
**Status:** review: AC1 to AC7 implemented on branch `us10-visitor-offers` (hpserver agent, 27/12), not reviewed yet
by the owner. Acceptance criteria are still the 26/12 **proposals** (see "Implementation" below).
**Leads to:** [accounts and joining](t7-accounts-and-joining.md): the visitor who finds an AMAP here asks to join it there.

## User story (brief v2 of 22/12, section 1.3, US10)

> Como visitante quero poder ver a oferta dos produtores nas AMAP activas na minha região.

As a visitor I want to see the producers' offer in the AMAPs that are active in my region.

## Sources

| Source | What it gives |
|---|---|
| Brief v2, US10 | The story above |
| Brief, section 1 | "Desenvolver uma plataforma que aloje múltiplas AMAP" |
| Professor, Sprint 1 presentation (16/12) | Asked how people find an AMAP |
| TP1 FR-02 (Should) | A public page per AMAP (presentation, producers and products, place and time, whether there are places), with "I want to join"; *(Could)* a portal listing all AMAPs with search by location |
| TP1 FR-04 | Each producer has a public profile: description, location, how it produces |
| TP1 FR-01 | An AMAP has a name, delivery point, distribution day and time, and contact |
| TP1 NFR-04, NFR-08 | Each role sees only what it needs; personal data protected (GDPR) |

## What exists today and what is missing

| Part | Today (`main`) | Missing |
|---|---|---|
| Public access | None: without sign-in only the health check and the sign-in work | Public, read-only routes and a public page |
| AMAP data | Only a name | Region (and, from FR-01, delivery place, day and time, contact) |
| "Active" AMAP | No state | A rule for what active means |
| Offer | Period offers per producer and period (US3), read only after sign-in | A public view of them |

## Questions for the client, with the assumption used if there is no answer

| # | Question | Provisional assumption (group decision, to record in the report) |
|---|---|---|
| Q-US10-1 | What is a "region": district, municipality, or a distance from a place? | The district of the AMAP's delivery place; the visitor chooses a district from a list |
| Q-US10-2 | When is an AMAP "active"? | When it has an open subscription period |
| Q-US10-3 | What of the offer is public: products, photos, delivery dates, prices? | Producers, their products and baskets with photo and reference price, and the delivery dates of the open period |
| Q-US10-4 | Do AMAPs and producers agree to be listed publicly? | Yes: the FAIR administrator creates them on the platform for that purpose; no co-producer data is ever public |
| Q-US10-5 | Is the visitor's location detected or chosen? | Chosen by the visitor; nothing about the visitor is stored |

## Proposed acceptance criteria

| # | Criterion | Source |
|---|---|---|
| AC1 | Without signing in, a visitor opens the public page and sees the active AMAPs | Brief v2; FR-02 |
| AC2 | The visitor chooses a region and sees only the active AMAPs of that region | Brief v2 |
| AC3 | For an AMAP, the visitor sees its producers and, for each one, the products and baskets offered in the open period, with photo, reference price and delivery dates | Brief v2; FR-02; FR-04 |
| AC4 | The public page shows no personal data of co-producers and no subscription, payment or account data | NFR-04; NFR-08 |
| AC5 | The public routes only read; every change still needs sign-in | NFR-04 |
| AC6 | An AMAP without an open period, or in a draft period only, is not listed | Q-US10-2 |
| AC7 | The page of an AMAP has "Quero aderir", which starts the joining request | FR-02; accounts and joining story |

## Impact to agree with the group

- **Domain model:** region of an AMAP (and its delivery place, if the group brings FR-01's fields in now). Bruno.
- **Access rules (T6, Bruno):** the first public routes besides sign-in; they must be listed one by one.
- **FAIR administrator screen:** the region is filled in when an AMAP is created or edited.
- **Report:** a new activity diagram (6.10) and section 7.10.

## Implementation (hpserver agent, Claude Code, 27/12)

Not reviewed yet by the owner. Branch `us10-visitor-offers`, started from `t7-accounts-and-joining` (Sprint 2 plan,
section 4: "Quero aderir" needs T7's joining request). Every point marked **provisional** follows the assumption of the
question table above, because the client has not answered yet.

### Provisional assumptions used

| Question | What the code does |
|---|---|
| Q-US10-1 region | `Region`: the 18 districts plus Açores and Madeira (`src/domain/region.ts`, Prisma enum `Region`). `AMAP.region` is optional: AMAPs created before US10 have none until the FAIR administrator sets it; they are listed only under "Todas as regiões" |
| Q-US10-2 active | An AMAP is active when it has an `OPEN` subscription period whose end date is today or later (Lisbon). **Added rule:** an OPEN period that has ended does not count (there is no CLOSED status yet). With two open periods (current and next) the current one is shown |
| Q-US10-3 public data | The farms that actively supply the AMAP (P6; an invited or applying farm is not shown), each with its products and baskets of the open period: name, description, photo, packaging, reference price and delivery dates; the period's dates and subscription deadline. Not public: payment options, offer ids, any person |
| Q-US10-4 consent | Nothing extra: every AMAP with an open period is listed |
| Q-US10-5 location | The visitor picks a region from a list; nothing is detected or stored |

### What each criterion does now

| AC | Where | Tests |
|---|---|---|
| AC1 | `GET /api/public/amaps` (no sign-in): the active AMAPs by name with region, open period and farm names. Screen `/amaps` (public, before sign-in), linked from the sign-in page and from T7's `/join` | `tests/publicOffer.test.ts` "US10 AC1" (2); `src/visitors/links.test.ts` "AC1, AC2, AC3" |
| AC2 | `?region=PORTO` filters; a region not on the list is 422 `INVALID_REGION`. The FAIR administrator sets the region when creating an AMAP (`POST /amaps` with `region`) or later (`PUT /amaps/:amapId/region`, FAIR only), on the FAIR screen (card "Região: … Alterar") | "US10 AC2" (4, one checks the Prisma enum is the domain list) |
| AC3 | `GET /api/public/amaps/:amapId`: each supplying farm with its items, photo, reference price and delivery dates; a farm with no offer yet is shown with "no offer yet". Uploaded photos (`GET /api/photos/:id`) can be read without sign-in. After the subscription deadline the page says subscriptions closed (`subscriptionsOpen: false`) but still offers "Quero aderir" | "US10 AC3" (5) |
| AC4 | The public answers are built field by field (`src/domain/publicOffer.ts`); the test checks no name, email, subscription or offer id leaks and that only the listed fields leave the server | "US10 AC4" (1) |
| AC5 | Without a session only GET/HEAD under `/api/public` (and photos) pass (`src/access/policy.ts`, `publicRead`); a change there is 401 without a session and 403 with one | "US10 AC5" (2) |
| AC6 | An AMAP with only a draft period, no period, or an open period that has ended is not listed and its page is 404 | "US10 AC6" (3) |
| AC7 | "Quero aderir" opens `/join?join=<id>` (T7). Before sign-in the sign-in page shows (with "Criar conta"); then the joining dialog for that AMAP opens, or a notice says why not (already a member, already asked, AMAP gone) | "US10 AC7" (1, visitor → account → request); `links.test.ts` "AC7" (2, `joinIntent`) |

### Files changed

- Backend: `prisma/schema.prisma` (enum `Region`, `AMAP.region`), migration `20261227003654_us10_amap_region`;
  `src/domain/region.ts` (new), `src/domain/publicOffer.ts` (new), `src/routes/publicOffers.ts` (new);
  `src/domain/subscriptionPeriod.ts` (AMAP region on create, `setAmapRegion`), `src/routes/subscriptionPeriods.ts`
  (`PUT /amaps/:amapId/region`), `src/repositories/{inMemory,prisma}SubscriptionPeriodRepository.ts`
  (`setAmapRegion`); `src/access/policy.ts` (public reading, region rule); `src/app.ts`, `src/server.ts`;
  `tests/publicOffer.test.ts` (new, 18 tests).
- Frontend: `src/visitors/` (new: `VisitorOffers.tsx`, `api.ts`, `links.ts` with `links.test.ts`, `regions.ts`,
  `messages.ts`, `visitors.css`); `src/App.tsx` (`/amaps` before sign-in); `src/admin/{Admin.tsx, messages.ts}` (region
  on create and edit); `src/subscriptionPeriods/api.ts` (`AMAP.region`, `createAmap` with region, `setAmapRegion`).
- Code of other stories touched: T6 (access rules: the first public reading routes; the sign-in page links to
  `/amaps`); T7 (`members/Join.tsx` reads `?join=` and links to `/amaps`; `members/messages.ts`); US1 (uploaded
  photos readable without sign-in); US2 (an AMAP has a region); the US4 screen's unit names are reused for packaging.
- Look: mockups D01 (list of AMAP cards, region filter) and D02 (AMAP page: period box with the join button, producers,
  "O que pode subscrever" table). Content from the ACs: no places left, manager, frequency or rules (not in the model).

### Domain model proposal (Bruno owns the model; `docs/tp2/diagrams/domainModel` not changed)

- `AMAP.region : Region [0..1]`, the district of the AMAP's delivery place (Q-US10-1).
- `Region` (enumeration): AVEIRO, BEJA, BRAGA, BRAGANCA, CASTELO_BRANCO, COIMBRA, EVORA, FARO, GUARDA, LEIRIA, LISBOA,
  PORTALEGRE, PORTO, SANTAREM, SETUBAL, VIANA_DO_CASTELO, VILA_REAL, VISEU, ACORES, MADEIRA.
- Glossary: "Active AMAP": an AMAP with an open subscription period that has not ended.

### Code review (`bmad-code-review`, 4 reviewers, 27/12)

Fixed: after the subscription deadline the page no longer says "O que pode subscrever" (`subscriptionsOpen`); the
region is a sub-resource `PUT /amaps/:amapId/region` instead of a `PATCH /amaps/:id` that only accepted a region; the
list route no longer loads every offer (only farm names); a broken `%` escape or a deeper `/amaps/a/b` path no longer
breaks the public page; `?join=` explains when no request can be opened and is taken out of the address even if loading
fails, with the decision in a tested pure function (`joinIntent`); `region: ""` on create means no region; tests added
for two open periods, the deadline, the exact public fields and the Prisma enum.

### Open decisions for the owner

1. **Photos without sign-in:** every uploaded photo (`/api/photos/<id>`, random ids) can be read without a session, not
   only those on the public page. Today only catalogue and farm photos are uploaded. Keep, or serve only the photos of
   active offers?
2. **"Active" also needs the period not to have ended** (an addition to Q-US10-2, since there is no CLOSED status).
3. **A supplying farm without an offer** in the open period is shown ("no offer yet"). Hide it instead?
4. **AMAPs without a region** (all existing ones, e.g. AMAP Porto in production) appear only under "Todas as regiões"
   until FAIR sets the region on its screen. No data migration sets it.
5. **The region list is kept twice** (backend `region.ts` = Prisma enum, checked by a test; frontend `regions.ts`, not
   checked against the backend).
6. **The public list has no paging or cache**; fine for the pilot's few AMAPs.
7. **"Quero aderir" stays after the subscription deadline** (joining for the next period); the page says subscriptions
   closed.
8. The public page always shows "Entrar", also to a signed-in person (it then opens their own screens).
9. A new activity diagram (6.10) and report section 7.10 (story "Impact") are not written.

### Not done

- FR-01's delivery place, day, time and contact of an AMAP, FR-02's "whether there are places" and FR-04's producer
  description and location: not in the ACs nor in the domain model.
- Frontend component tests of the screens (the repository tests pure functions only).

