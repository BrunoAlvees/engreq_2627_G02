# 7.1 US1 – Product Catalogue (report section draft)

**Owner:** Leonor · **Status:** draft for the owner and the group to review. The story map and the prioritisation rationale are **proposals**: the group decides them (plan, decisions D3 and D4).

## User Story

| | |
|---|---|
| **User story** | As a Producer I want to define the catalogue of products I produce, with name, short description, photo, reference price and delivery units of each product. A product may be simple (e.g. aged goat cheese) or composite (e.g. a basket of mixed vegetables; the elements of a basket are often sold separately). |
| **Owner** | Leonor |
| **Description** | The producer registers what the farm produces (products, classified by type and family) and what it sells: **simple offers** (one product in one packaging, with a reference price) and **baskets** (composite offers made of products with quantities). The catalogue is the basis of the offer created in US3. |

## Story Map (MVP / MVI1 / MVI2 / Backlog) – proposal

| Level | Items |
|---|---|
| **MVP** | Create products with name, short description, photo, type and base unit · create simple offers (packaging, delivery unit, reference price) · create baskets with a composition of products and quantities (e.g. 2 kg of potato) · list the catalogue (products, simple and composite offers) · mandatory-field and price validation · edit through the API |
| **MVI1** | Edit screen for products, simple offers and baskets (the API is in the MVP, AC9) |
| **MVI2** | Product search and filters by type and family (domain model D2) |
| **Backlog** | Photo upload (today: URL) · delete or archive offers not used in any period · composition per delivery date (needs the delivery dates of US2; Q1 answered: the content changes on each delivery) · seasonal availability |

## Prioritisation Rationale – proposal

- **MVP.** Without products and offers nothing else works: US3 (offer), US4 (subscription) and US5 (amounts) all start from the catalogue. Basket composition is in the MVP because the brief names composite products as part of this story, and the defence feedback asks for the basket to be broken down into products so that KPIs (US7) can be computed. Effort: small to medium, one resource per kind of offer.
- **MVI1.** Editing is needed soon (prices and descriptions change), but the first offers can be created without it, and it only depends on the MVP.
- **MVI2.** Filters help when a catalogue is large; a pilot AMAP has few products, so it adds little value early. It depends on the classification already stored in the MVP.
- **Not justified (Backlog).** Items without an immediate need or that depend on open client questions.

## Acceptance Criteria

Each criterion has at least one automated test (`app/backend/tests/catalogue.test.ts`; 48 tests passing in the backend after the code review of 07/12).

1. **AC1** A producer defines a simple product (with its base unit) and a simple offer for it (packaging amount and unit, reference price); both appear in the catalogue, and so does a product with no offer.
2. **AC2** A producer defines a basket with name, description, photo, reference price and a composition of its own products with quantities (e.g. 2 kg of potato); it appears as composite. A basket is delivered as one unit.
3. **AC3** Name, description and photo are mandatory; the photo must be an http(s) URL.
4. **AC4** The reference price is a positive integer in euro cents; quantities are greater than 0; the unit is a known unit.
5. **AC5** A basket has at least one line with a quantity greater than 0, repeats no product, uses only products of the same producer, and each line uses the product's base unit.
6. **AC6** Each producer has its own catalogue and cannot sell or use another producer's products.
7. **AC7** A product has a type; a type belongs to a family.
8. **AC8** REST: 201 and a `Location` that can be read back on creation, 404 unknown producer or item, 422 validation, 400 malformed JSON.
9. **AC9** A producer edits its products, simple offers and baskets, with the same validation, and cannot edit another producer's items. In Sprint 1 this is delivered through the API; the edit screen is MVI1.

## Screenshots

![US1: the producer's catalogue with two simple offers and one basket](img/us1_catalogue_screen.png)

*Figure 7.1.1: product catalogue screen (React) with the creation forms and the list of simple and composite offers. Sample data; the photos are placeholders.*
