# US1: Product catalogue

**Owner:** Leonor · **Branch:** `us1-product-catalogue` · **Sprint:** 1 · **Due:** 07/12/2026
**Status:** done: reviewed by Bruno and merged into `main` on 07/12. **Completed on 09/12 (Bruno, branch `us1-catalogue-complete`):** photo upload, packaging type, edit and delete on the screen (AC10 to AC12, AC3 and AC9 updated). Still open: the basket composition per delivery date (A1). Not checked by Leonor yet.

## User story (brief, section 1.3, item 1)

> As a Producer I want to define the catalogue of products I produce, with name, short description, photo, reference price and delivery units of each product. A product may be simple (e.g. aged goat cheese) or composite (e.g. a basket of mixed vegetables; note that the elements of a basket are often sold separately).

## Domain model used

[Domain model](../../docs/tp2/diagrams/domainModel/DomainModelTP2EN.md), same names: **Producer** (a farm), **ProductFamily**, **ProductType**, **Product** (what is produced), **SimpleOffer** (one product in one packaging, with a reference price), **Basket** (composite offer) with **BasketLines** (**Product × quantity**, e.g. 2 kg of potato, so KPIs and the harvest list count products directly). Decisions D1 to D5 and D12 apply (product separate from offer; family and type are classes; one packaging = one SimpleOffer; a basket belongs to one producer; plain associations only).

## Acceptance criteria and tests

Every criterion is covered by at least one automated test in `app/backend/tests/catalogue.test.ts` (the `describe` blocks are named AC1 to AC9). **The criteria are derived only from the brief text and the validated domain model; the group must confirm them.**

| # | Acceptance criterion | Test |
|---|---|---|
| AC1 | A producer defines a simple product (name, description, photo, base unit) and a simple offer for it (packaging amount + unit, reference price). Both appear in the catalogue; a product with no simple offer also appears (review 07/12). | `AC1` |
| AC2 | A producer defines a composite offer (basket) with name, description, photo, reference price and a composition of its own **products with quantities** (e.g. 2 kg of potato). It appears in the catalogue as composite. A basket is delivered as one unit (A9). | `AC2` |
| AC3 | Name, description and photo are mandatory; the photo is one **uploaded to the platform** (JPEG, PNG or WebP, at most 2 MB, checked by its first bytes) or an http(s) URL; blank values are rejected (422). | `AC3`, `AC11` |
| AC4 | The reference price is a positive integer in euro cents, at most 2 147 483 647; quantities are greater than 0, below 10^9 and have at most 3 decimals; the unit is one of the known units (422). | `AC4` |
| AC5 | A basket has at least one composition line with a quantity greater than 0, no product is repeated, every line is a product of the same producer and uses that product's base unit (422). | `AC5` |
| AC6 | Each producer has its own catalogue: a producer cannot sell another producer's product nor put it in a basket, and lists only its own offers (domain model D5). | `AC6` |
| AC7 | A product has a type and a type belongs to a family; unknown ones are rejected; families and types can be listed. | `AC7` |
| AC8 | REST behaviour: 201 + `Location` on creation, and `GET` on that `Location` returns the item (200); 404 for an unknown producer or item; 422 for validation; 400 for malformed JSON. | `AC8` |
| AC9 | A producer edits its products, simple offers and baskets (the id and the owner never change); the same validation applies; it cannot edit another producer's item (404). Also on the screen since 09/12 ("Editar" on each row). | `AC9` |
| AC10 | A simple offer may say how it is packed: bag, box, tray, jar, bottle or net (or loose); its content stays a quantity in a unit ("a 5 kg bag of potatoes"), so the harvest list can add up kilos (Bruno, 09/12). | `AC10` |
| AC11 | The producer uploads a photo from the phone or the computer; the screen makes it smaller (at most 1600 px, JPEG) before sending it; `GET` on its address gives the image back (Bruno, 09/12). | `AC11` |
| AC12 | The producer deletes its own products, simple offers and baskets (204), after a second click on the screen; a product still sold in an offer or basket, or an offer that is part of a period offer (US3), cannot be deleted (409) (Bruno, 09/12). | `AC12` |
| AC13 | Packaging types are a list shared by all farms (bag, box, tray, jar, bottle and net to start with); a producer adds a new one from the offer form (201), a name already used in any case is refused (409), and the new one can be used at once (Bruno, 09/12). | `AC13` |

Result (09/12): `npm test` → **154 tests passing** after AC13 (138 before it) in the whole backend, 8 of them new for AC10 to AC12 and the access rules. Before, 07/12: **48 tests passing** (47 catalogue + 1 health) after the code review of 07/12. `npm run build` (backend and frontend) compiles without errors.

## REST resources

| Method and path | What it does |
|---|---|
| `POST/GET /api/producers` · `GET …/:id` | Create / list / read producers (farms). *Only until authentication exists (T6).* |
| `POST/GET /api/product-families` · `GET …/:id` · `POST/GET /api/product-types` · `GET …/:id` | Classification |
| `POST/GET /api/producers/:id/products` · `GET/PUT …/products/:productId` | Products of a producer |
| `POST/GET /api/producers/:id/simple-offers` · `GET/PUT …/simple-offers/:offerId` | Simple offers |
| `POST/GET /api/producers/:id/baskets` · `GET/PUT …/baskets/:basketId` | Composite offers |
| `GET /api/producers/:id/catalogue` | Products, simple and composite offers together |

## Assumptions (not decided by the client or the group: confirm or change)

| # | Assumption | Why it is open |
|---|---|---|
| A1 | The composition of a basket is stored on the basket itself, as lines **Product × quantity**. The domain model has one **BasketComposition per delivery date** (Q1 answered by the professor on 02/12: the content changes on each delivery); dates only exist with US2, so the per-date composition waits for US2 (as agreed with Bruno). | Q1 is answered; this part depends on US2 |
| A2 | ~~The photo is stored as an http(s) URL; there is no upload.~~ **Replaced on 09/12:** photos are uploaded and kept in PostgreSQL (table `Photo`, so they are backed up with the data and need no file volume on the server); an http(s) URL is still accepted. | Bruno, 09/12: a producer takes the photo with the phone |
| A3 | Delivery units: `KG, G, L, ML, UNIT, DOZEN, BUNCH`, plus an optional **packaging type** of a simple offer: `BAG, BOX, TRAY, JAR, BOTTLE, NET` (AC10). | Units confirmed by Bruno on 09/12; packaging types added at his request ("a bag of potatoes") |
| A4 | ~~Producers are created by the API only to own a catalogue.~~ Since T6 (09/12) the FAIR administrator creates the farms (`/admin`), and only a farm's people with the CATALOGUE permission change its catalogue. | T6 done |
| A5 | Only euros; money in cents. | TP1 NFR-14 |
| A6 | "Short description" has no maximum length. | The brief gives no limit |
| A7 | Families and types start empty; the producer or an administrator creates them. There is no seed list. | No source lists the families |
| A8 | **Delete added on 09/12** (AC12): what is still in use cannot be deleted (409), so period offers (US3) never lose their lines. | Decided by Bruno, 09/12 |
| A9 | A **basket is delivered as one unit**; it has no delivery unit of its own. | Decided by Bruno in the code review (07/12); the brief asks for "delivery units of each product" |
| A10 | Every **Product has a base unit**; basket lines must use it, so quantities of one product can be added up (KPIs, harvest list). Simple offers keep their own packaging unit (e.g. potato counted in KG, sold in a 500 G box). | Decided by Bruno in the code review (07/12); the domain model gets this attribute (R5) |

## What was not verified

- The **PostgreSQL storage** (`PrismaCatalogueRepository`, schema and migrations `20261204120000_us1_catalogue`, regenerated on 06/12 for the new `BasketLine`, and `20261207120000_us1_product_unit` from the code review) compiles and the schema validates, but it was **not run against a real database** (Docker was not running on the machine). The automated tests use the in-memory repository. **Run `npm run db:up`, then `npx prisma migrate deploy -w backend`, then `npm run dev:backend`, and try the catalogue before relying on it.**
- 09/12: the screen edits and deletes items, uploads photos and has the packaging type; tried in the browser (desktop and phone width) on PostgreSQL. Photo taken with a real phone camera: not tried yet.
- (07/12, before) The React screen had only the creation forms and the catalogue list. The screen changes of 07/12 (base unit, products list) were built but not tried in a browser.
- `npm run lint -w frontend` shows one React Compiler *warning* (a `setState` inside an effect to load data).

## Files changed

- `app/backend/src/domain/types.ts`, `app/backend/src/domain/catalogue.ts` (domain types and service)
- `app/backend/src/repositories/inMemoryCatalogueRepository.ts`, `app/backend/src/repositories/prismaCatalogueRepository.ts`
- `app/backend/src/routes/catalogue.ts`, `app/backend/src/app.ts`, `app/backend/src/server.ts`
- `app/backend/prisma/schema.prisma`, `app/backend/prisma/migrations/20261204120000_us1_catalogue/`, `app/backend/prisma/migrations/20261207120000_us1_product_unit/`, `app/backend/prisma/migrations/migration_lock.toml`
- `app/backend/tests/catalogue.test.ts`
- `app/frontend/src/App.tsx`, `app/frontend/src/catalogue/` (`api.ts`, `Catalogue.tsx`, `catalogue.css`)
- `docs/tp2/sprint1_report/7_1_US1ProductCatalogueEN.md`, `docs/tp2/sprint1_report/6_6_ProductCatalogueManagementEN.md`, `docs/tp2/sprint1_report/img/us1_catalogue_screen.png`
- `docs/tp2/ai-usage-log.md`
- `_bmad-output/implementation-artifacts/us1-product-catalogue-review.md` (code review, 07/12)
- Not US1: `_bmad-output/implementation-artifacts/us3-producer-offer.md` (US3 story draft, documentation only)
- 09/12 (Bruno): `src/domain/photo.ts`, `src/routes/photos.ts`, `src/repositories/inMemoryPhotoRepository.ts`, `prismaPhotoRepository.ts`, migration `20261209220000_us1_photos_packaging_type`; `types.ts`, `catalogue.ts`, catalogue repositories and routes (delete, packaging type), `access/policy.ts` (delete and photo rules), `app.ts`, `server.ts`; `tests/catalogue.test.ts`, `tests/access.test.ts`; frontend `catalogue/Catalogue.tsx`, `PhotoField.tsx`, `api.ts`, `messages.ts`, `catalogue.css`
- 09/12 (Bruno), screen redesign (no API change): `catalogue/Catalogue.tsx`, `catalogue.css`, `messages.ts`, `PhotoField.tsx`. Bruno found the old screen confusing (every form and both tables on one page). New layout from the mockup "FAIR-AMAP: Cabaz e catálogo" in Claude Design (after TP1 D05): the catalogue list is the page, with filters All / Offers / Baskets / Products; "New product", "New offer" and "New basket" open one form at a time in a side panel (above the list on a phone); Edit opens the same panel filled in, with Delete inside it; family and type side by side in the product form, with "+ New family" and "+ New type"; the basket starts empty and products are added one line at a time; the offer form previews how it shows in the catalogue. Checked in the browser (create, edit, delete, in-use refusal, phone width).
- 09/12 (Bruno), forms in a modal window: on a small computer screen the side panel fell below the list, so the form now opens in a modal over the list (full screen on a phone; Escape, the close button or a click outside closes it). `Catalogue.tsx`, `catalogue.css`.
- 09/12 (Bruno), packaging types producers can add to (AC13): the fixed enum became a PackagingType table (migration `20261210090000_us1_packaging_type_list`, keeps the existing values as ids), `GET/POST /api/packaging-types`, access rule as product types; "+ Nova embalagem" in the offer form. `types.ts`, `catalogue.ts`, both catalogue repositories, `routes/catalogue.ts`, `access/policy.ts`, `schema.prisma`; tests in `catalogue.test.ts` and `access.test.ts`; frontend `api.ts`, `Catalogue.tsx`, `messages.ts`. Migration checked on the local database and on an empty one.
- 09/12 (Bruno), new type: "+ New type" was only shown after a family was chosen, so Bruno did not find it. It now always shows; its small form asks for the family, and the new type is selected in the product form. `Catalogue.tsx`.
