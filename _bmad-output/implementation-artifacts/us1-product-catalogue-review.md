# Code review: US1 Product catalogue

**Branch:** `us1-product-catalogue` (Leonor) against `main` · **Reviewer:** Bruno · **Date:** 07/12/2026
**Method:** `bmad-code-review` (4 independent reviewers: Blind Hunter, Edge Case Hunter, Verification Gap, Acceptance Auditor); every finding checked against the code before triage
**Spec:** `_bmad-output/implementation-artifacts/us1-product-catalogue.md` (AC1 to AC9) · **Diff:** 21 files, +1756 / −20

**Result:** 6 decisions (taken) · 9 patches · 3 defer · 12 rejected. Status: **all 9 patches applied on 07/12** (branch `us1-review-fixes`, from `us1-product-catalogue`); 48 tests passing, backend and frontend build. Waiting for Leonor's check before the merge into `main`.

What is good: domain names follow the model (Product, SimpleOffer, Basket, BasketLine → Product, ProductFamily/ProductType); Money in cents and Quantity + Unit enum (no plain strings); REST resources with 201/404/422/400; empty, duplicate, foreign-product and zero-quantity basket lines are rejected and tested; 27 tests.

## Decisions (taken by Bruno, 07/12)

- [x] **`Location` headers point to URLs that do not exist** → add `GET /:id` for producers, families, types, products, simple offers and baskets (becomes patch P5).
- [x] **A product with no simple offer does not appear in the catalogue** → the catalogue (API and screen) also lists the producer's products (patch P6).
- [x] **Baskets have no delivery unit** → a basket is always delivered as 1 unit; write it as an assumption in the story (no code change).
- [x] **The units of one product are not consistent** → Product gets a base unit; basket lines must use the product's unit (422 otherwise) (patch P7). The domain model gets this attribute too (R5).
- [x] **Editing (AC9) has no screen** → in Sprint 1, AC9 is delivered by the API only; mark the edit screen as MVI1 in diagram 6.6 and section 7.1 (patch P8).
- [x] **No `Offer` type in the code** → add an `Offer` union type (SimpleOffer | Basket) now, same names as the domain model (patch P9).

## Patch (clear fix)

- [x] **[Patch P1] AC9 is tested on products only** [`app/backend/tests/catalogue.test.ts`, describe `AC9`] — add tests: producer A edits producer B's simple offer and basket → 404 and B's item unchanged; PUT on an unknown id → 404. (Removing the ownership check from `updateSimpleOffer`/`updateBasket` today breaks no test.)
- [x] **[Patch P2] Other acceptance criteria only partly tested** [`app/backend/tests/catalogue.test.ts`] — AC3: basket without name/description/photo, non-http photo on basket, blank description/photo on product; AC4: basket reference price (0, negative, decimal, string); AC6: `composite` and `GET /products` exclude the other producer's items; AC8: `Location` on products and baskets, 404 for an unknown producer on POST offers/baskets and on PUT.
- [x] **[Patch P3] Validation accepts values the database cannot store** [`app/backend/src/domain/catalogue.ts:80-99`, `prisma/schema.prisma`] — `quantity()` accepts any amount > 0 but columns are `DECIMAL(12,3)`: 0.0004 is stored as 0.000 (breaks "> 0") and ≥ 10^9 overflows (500). `money()` accepts any positive integer but `referencePriceCents` is a 32-bit `INTEGER`: above 2 147 483 647 gives 500. Fix: at most 3 decimals and < 10^9 for quantities, ≤ 2 147 483 647 cents for prices, both as 422; add tests.
- [x] **[Patch P4] Every `SyntaxError` becomes 400 INVALID_JSON** [`app/backend/src/app.ts`, error handler] — a bug elsewhere that throws `SyntaxError` is reported as a client error and not logged. Fix: also check `(err as { type?: string }).type === 'entity.parse.failed'`.

- [x] **[Patch P5] `GET /:id` for every resource created with 201** [`app/backend/src/routes/catalogue.ts`] — and a test that follows each `Location` and gets 200.
- [x] **[Patch P6] Products in the catalogue** [`CatalogueService.catalogue()`, `Catalogue.tsx`] — add `products` to the response and the screen; extend the AC1 test.
- [x] **[Patch P7] Base unit on Product** [`types.ts`, `catalogue.ts`, `schema.prisma` + new migration] — basket lines in another unit → 422; test.
- [x] **[Patch P8] Edit screen marked as MVI1** [`6_6_ProductCatalogueManagementEN.md`, `7_1_US1ProductCatalogueEN.md`, story AC9].
- [x] **[Patch P9] `Offer` type** [`app/backend/src/domain/types.ts`] — `type Offer = SimpleOffer | Basket`, used by the catalogue response.

**How the patches were applied (07/12):** P7 adds `unit` to Product (domain type, Prisma schema, new migration `20261207120000_us1_product_unit`; existing products get `UNIT` and should be checked) and the error `UNIT_MISMATCH`; P5 adds `GET /:id` with the same ownership check as `PUT`; P6 adds `products` to `GET /catalogue` and a "Products I produce" list on the screen; P9 adds `type Offer` in `types.ts` and types the catalogue response with it. 20 new tests; removing the ownership check from `updateSimpleOffer`/`updateBasket` now makes a test fail (checked).

## Defer

- [x] **[Defer] The PostgreSQL repository is never run by a test** [`app/backend/src/repositories/prismaCatalogueRepository.ts`] — deferred: needs a database in the test path. All 27 tests use the in-memory repository; Decimal mapping, the basket `$transaction` and `updateBasket` (returns the input, not the stored row) are unverified. Already noted in the story; add an integration test (skipped unless `DATABASE_URL` is set) before Sprint Review.
- [x] **[Defer] Ownership depends only on the producer id in the URL** — deferred: authentication and roles are task T6 (João). Until then, 6.6 and 7.1 should not say the rule is enforced for an authenticated producer.
- [x] **[Defer] Units and API types copied by hand between backend and frontend** [`app/backend/src/domain/types.ts`, `app/frontend/src/catalogue/api.ts`] — deferred: no bug today, but the unit list is still to be confirmed (A3) and the copies have already drifted. Later: share one types module or expose `GET /api/units`.

## Rejected

- Cascade delete and composite key on BasketLine contradict D12 — no delete endpoint exists, so the rule never runs; D12 is about the domain model, not database keys.
- `currency: null` accepted as EUR — harmless, only EUR exists.
- Payload > 100 kb or wrong charset → 500 instead of 413/415 — unlikely; fix adds branches.
- Two concurrent PUTs on one basket → 500 — unlikely in the pilot.
- Frontend: stale data when switching producer quickly, price "1.234,50" → generic error, basket line unit defaults to KG, double load after creating a producer, producer not kept in the URL, API health check removed from `App.tsx` — low and cosmetic for a Sprint 1 screen.
- No unique names or indexes — not asked by the client; negligible at pilot size.
- Basket line order from PostgreSQL not guaranteed — cosmetic.
- Migration `20261204120000_us1_catalogue` regenerated in place on 06/12 — not merged yet; whoever applied the 04/12 version only needs to reset the local database.

## Notes for the owner (not code)

- The story's "Files changed" list misses `migration_lock.toml`, `6_6_ProductCatalogueManagementEN.md`, `ai-usage-log.md` and `us3-producer-offer.md` (definition of done).
- The US3 story draft is in the US1 branch (one story at a time): fine as documentation, but say so in the story or move it.
- The `ai-usage-log.md` line of 04/12 says "Not reviewed yet": update it after this review.
