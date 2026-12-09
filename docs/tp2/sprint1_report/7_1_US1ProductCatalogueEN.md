# 7.1 US1 – Product Catalogue (report section draft)

**Owner:** Leonor · **Status:** draft for the owner and the group to review. Updated 09/12 after the code review (Bruno, 07/12) and the features Bruno added to US1 on 09/12. The story map and the prioritisation rationale are **proposals**: the group decides them (plan, decisions D3 and D4).
Details, assumptions and what was not verified: [US1 story file](../../../_bmad-output/implementation-artifacts/us1-product-catalogue.md) and its [code review](../../../_bmad-output/implementation-artifacts/us1-product-catalogue-review.md).

## User Story

| | |
|---|---|
| **User story** | As a Producer I want to define the catalogue of products I produce, with name, short description, photo, reference price and delivery units of each product. A product may be simple (e.g. aged goat cheese) or composite (e.g. a basket of mixed vegetables; the elements of a basket are often sold separately). |
| **Owner** | Leonor |
| **Description** | The producer registers what the farm produces (products, classified by type and family, counted in a base unit) and what it sells: **simple offers** (one product in one packaging, with a reference price) and **baskets** (composite offers made of products with quantities, delivered as one unit). The catalogue is the basis of the offer created in US3. |

## Story Map (MVP / MVI1 / MVI2 / Backlog) – proposal

| Level | Items |
|---|---|
| **MVP** | Create products with name, short description, photo, type and base unit · create simple offers (packaging, delivery unit, reference price) · create baskets with a composition of products and quantities (e.g. 2 kg of potato) · list the catalogue (products, simple and composite offers) · mandatory-field and price validation · edit through the API |
| **MVI1** | Edit and delete on the screen · photo upload from the phone or the computer · packaging types (bag, box, tray, jar, bottle, net) the producer can add to |
| **MVI2** | Product search and filters by type and family (domain model D2); the screen already filters by kind (offers, baskets, products) |
| **Backlog** | Composition per delivery date (needs the delivery dates of US2; Q1 answered: the content changes on each delivery) · archive instead of delete · seasonal availability |

## Prioritisation Rationale – proposal

- **MVP.** Without products and offers nothing else works: US3 (offer), US4 (subscription) and US5 (amounts) all start from the catalogue. Basket composition is in the MVP because the brief names composite products as part of this story, and the defence feedback asks for the basket to be broken down into products so that KPIs (US7) can be computed. Effort: small to medium, one resource per kind of offer.
- **MVI1.** Editing, deleting and uploading a photo make the catalogue usable by a real producer (prices change, a photo from the phone is easier than a link). They depend only on the MVP, and the review and the screen tests showed they were needed before the demo.
- **MVI2.** Filters help when a catalogue is large; a pilot AMAP has few products, so it adds little value early. It depends on the classification already stored in the MVP.
- **Not justified (Backlog).** Items without an immediate need or that depend on open client questions.

## Acceptance Criteria

Each criterion has at least one automated test (`app/backend/tests/catalogue.test.ts`, 58 tests; 156 in the whole backend on 09/12).

1. **AC1** A producer defines a simple product (with its base unit) and a simple offer for it (packaging amount and unit, reference price); both appear in the catalogue, and so does a product with no offer.
2. **AC2** A producer defines a basket with name, description, photo, reference price and a composition of its own products with quantities (e.g. 2 kg of potato); it appears as composite. A basket is delivered as one unit.
3. **AC3** Name, description and photo are mandatory; the photo is uploaded to the platform or an http(s) URL.
4. **AC4** The reference price is a positive integer in euro cents; quantities are greater than 0; the unit is a known unit.
5. **AC5** A basket has at least one line with a quantity greater than 0, repeats no product, uses only products of the same producer, and each line uses the product's base unit.
6. **AC6** Each producer has its own catalogue and cannot sell or use another producer's products.
7. **AC7** A product has a type; a type belongs to a family.
8. **AC8** REST: 201 and a `Location` that can be read back on creation, 404 unknown producer or item, 422 validation, 400 malformed JSON.
9. **AC9** A producer edits its products, simple offers and baskets, with the same validation, and cannot edit another producer's items (API and screen).
10. **AC10** A simple offer says how it is packed (bag, box, tray, jar, bottle, net) while its content stays a quantity in a unit.
11. **AC11** The producer uploads a photo (JPEG, PNG or WebP, at most 2 MB); the screen makes it smaller before sending it.
12. **AC12** The producer deletes its own items after a second click; an item still used in an offer, basket or period offer cannot be deleted (409).
13. **AC13** Packaging types are a list shared by all farms; a producer adds a new one from the offer form.

Access (task T6, rules in `access/policy.ts`): a signed-in person of the farm with the CATALOGUE permission (401 / 403 otherwise).

## Screenshots

![US1: the producer's catalogue, a list of the baskets, simple offers and products with a button to edit each](img/us1_catalogue_screen.png)

*Figure 7.1.1: "Basket and catalogue" screen (React, base components). The list shows the farm's baskets, simple offers and products with photo, price and an "Editar" button; the forms to create a product, an offer or a basket open from the buttons at the top. Sample data; the photos are placeholders; the interface is in Portuguese and has an EN switch.*
