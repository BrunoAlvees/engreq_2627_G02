# US10: a visitor sees the producers' offer in the active AMAPs of their region

**Owner:** to assign at Sprint 2 planning · **Sprint:** 2 · **Due:** 03/01/2027
**Status:** draft (Bruno with Claude Code, 26/12). Acceptance criteria are **proposals**; no code yet.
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
