# Sprint 1 Review: talking points and demo run sheet (task C4)

**Owner:** Liane (C4; she also leads the review, because Bruno cannot on 13/12) · **Status:** draft of 13/12.
**Brief (1.2):** "No final de cada iteração deverá ser feito o sprint review onde a equipa apresentará também o trabalho
ao product owner e cliente." **Sources:** demo script in the [Sprint 1 plan](Sprint1PlanEN.md) (section 2.2), report
sections 3, 8 and 10.

**Format.** A live demo of the published application, with no slides (slides only if the lecturer asks for them). The
talking points below open and close the demo. The demo is the acceptance test of Sprint 1 (plan 2.2): one subscription
period of AMAP Porto, from the catalogue to the KPIs.

## Talking points

**1. FAIR-AMAP, Sprint 1 Review (23/11 – 13/12/2026)**
- Group 02: Bruno Alves (Scrum Master), Jakub Piwko, João Mata, Leonor Marinho, Liane Duarte.
- Published at https://fairamap.b-host.me.

**2. Sprint goal**
- A first MVP that runs **one complete subscription period** of an AMAP (pilot: AMAP Porto).
- The seven user stories of the brief form one chain:
  catalogue (US1) → period (US2) → offer (US3) → subscription (US4) → amounts (US5) → deliveries (US6) → KPIs (US7).

**3. What is done**

| US | Story | Owner | Status |
|---|---|---|---|
| US1 | Product catalogue | Leonor | Done |
| US2 | Subscription period | Liane | Done |
| US3 | Product offer | Leonor | Done |
| US4 | Offer subscription | Jakub | Done |
| US5 | Amount calculation | Bruno | Done |
| US6 | Delivery registration | João | Done |
| US7 | Management KPIs | João | Done (review by João pending) |

- Every acceptance criterion has an automated test (292 tests); each push runs them, and only a version that passes
  is published.
- Sign-in with one role per person (FAIR administrator, AMAP Manager, Co-producer, farm people); PT/EN interface.

*(Live demo here: see the run sheet below; then the last two points.)*

**4. Decisions the group took without the client** (there are no more client meetings; ask the lecturer for feedback)
- The subscription deadline is set per period by the AMAP Manager (D17), so producers know the quantities before the
  first delivery.
- The payment option says *when* the co-producer pays: upfront, monthly or per delivery (D14).
- Delivered quantities do not change what co-producers pay: they share the production risk (US5).
- Still open, decided at Sprint 2 Planning from the brief and the TP1 interviews: the delivery place and time of each
  farm (B-04), who is told when a delivery changes (B-10, B-13), collection confirmation (B-17).

**5. Next: Sprint 2 (14/12/2026 – 10/01/2027)**
- The new user stories of the brief, prioritised with the Sprint 1 items (story map + MoSCoW).
- First items (MVI1): basket content per delivery date (B-01), each notification stored and shown (B-03),
  safe payments (B-05), statements saved (B-07), harvest list per delivery date for the field workers (B-09, K3).
- Quality gaps found in Sprint 1 (report section 8): daily database backup (NFR-11); payments paid straight to each
  farm (NFR-17, NFR-19); page times measured with 200 co-producers (NFR-09, NFR-10).

## Demo run sheet

**Before the review (check on the day)**
- [ ] The site is up: https://fairamap.b-host.me/api/health answers (it runs on a home PC).
- [ ] The sign-in emails of each persona: FAIR administrator, AMAP Porto manager, Sofia (BioGoods), Daniel (Quinta da
      Serrinha), Luisa and a second co-producer. The demo password is known to the group; it is never written in the
      repository (decision A7 of T6: to change after the Sprint Review).
- [ ] AMAP Porto has no period that overlaps 01/01–30/06/2027 (otherwise the new period is refused: periods of one
      AMAP cannot overlap). If one exists from testing, use other dates or show the existing one.
- [ ] A Stripe test card at hand for the payment (4242 4242 4242 4242, any future date, any CVC).
- [ ] Backup if the site is down: the screenshots of section 7 of the report.

**Steps** (plan 2.2; each passes when the persona sees the result on the screen)

| # | US | Signed in as | Does | Shows |
|---|---|---|---|---|
| 1 | — | FAIR administrator | AMAP Porto and the two farms exist | The list of AMAPs and farms |
| 2 | US1 | Sofia (BioGoods) | Products potato, onion, pumpkin, eggs; offers "eggs, dozen", "potato 1 kg"; basket "farm basket" (2 kg potato, 1 kg onion, 1 kg pumpkin) | Products, offers and the basket's composition |
| 3 | US1 | Daniel (Serrinha) | Olive oil, offer "olive oil, 0.75 L" | Only his own catalogue |
| 4 | US2 | AMAP Porto manager | Both farms supply the AMAP; period 01/01–30/06/2027; repeated dates every 2 weeks on Tuesday (12/01, 26/01, 09/02…); optional subscription deadline; opens the period | "2 of 2 producers notified by email" |
| 5 | US3 | Sofia | Basket on every date, eggs on 12/01 and 09/02; payment monthly in 6 instalments | Her offer |
| 6 | US3 | Daniel | Olive oil on 26/01; payment in full before the first delivery | His offer |
| 7 | US4 | Luisa | Basket on each date, eggs on 12/01, one olive oil; pays the first BioGoods instalment (Stripe test) | Her subscription and payment plan |
| 8 | US4 | AMAP Porto manager | Records Daniel's olive oil as paid in cash | The payments of the period |
| 9 | US4 | Second co-producer | Basket on 12/01 and 26/01 | Their subscription |
| 10 | US6 | Sofia | Delivery of 12/01: Luisa's eggs 0 (missing), baskets as subscribed | Delivered next to subscribed |
| 11 | US5 | AMAP Porto manager | Calculates the amounts of the period | What each co-producer pays and each producer receives, with balances |
| 12 | US7 | AMAP Porto manager | Reads K1 and K2 | Value delivered per producer; average value subscribed per co-producer |

**During the review, write down** (for report section 2.2 and the conclusion): who attended, which steps were shown and
which failed, the feedback on the group's decisions (point 4), and any feedback or new request (it goes to the backlog).
