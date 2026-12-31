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

## Result of the review (13/12/2026)

**How it was run.** There was no meeting with the client or the lecturer before the report was due, so a group member ran
the demo on 13/12, on their PC, on a local copy of the version in `main` (commit 3a02926): an empty database with
test accounts of the six personas (`.test` emails). The browser steps were carried out by an AI agent (Claude Code)
while that member watched (logged in the AI-usage log). During the 12 steps, emails were only printed in the server log;
card payments used Stripe in test mode (a group member's own test key, kept only in the local `.env`), so no real
payment was made. Real email sending was tested after the steps (see below).

| # | Result | Note |
|---|---|---|
| 1 | Passed | AMAP Porto, BioGoods and Quinta da Serrinha listed. |
| 2 | Passed | 4 products with photo; offers "eggs, tray, 1 dozen, 3.00 €" and "potato, bag, 1 kg, 1.20 €"; basket 2 kg potato + 1 kg onion + 1 kg pumpkin, 8.00 €. |
| 3 | Passed | Daniel sees only his catalogue: olive oil, bottle, 0.75 L, 9.50 €. |
| 4 | Passed, with **defect F1** | Period 01/01–30/06/2027 ("6 months" fills the end date 30/06); 13 Tuesdays every 2 weeks (12/01 … 29/06); no deadline (default: eve of the first delivery). "Period opened. 2 of 2 producers notified by email"; the server log shows both emails (farm contact and farm people). **F1:** adding a farm *with* a contact email fails ("You do not have permission"): the screen saves the email before linking the farm to the AMAP, and only the manager of an AMAP the farm already supplies may change that email. Adding the farm first and the email after works. |
| 5 | Passed | Basket on every date, eggs on 12/01 and 09/02, 6 monthly instalments. |
| 6 | Passed | Olive oil on 26/01, paid in full before the first delivery. |
| 7 | Passed | Luisa: 107.00 € to BioGoods (6 instalments: 5 × 17.84 € + 17.80 €) and 9.50 € to Serrinha; total 116.50 €. First instalment paid with the Stripe test card: instalment 1 "Paid", 17.84 € paid, 89.16 € left. (Locally, Stripe returned to the API port instead of the web app; this comes from the local dev setup, where the return address is taken from the request, and was handled by opening the same address on the app.) |
| 8 | Passed | 9.50 € recorded as paid in cash; the line shows "Paid". |
| 9 | Passed | Second co-producer: basket on 12/01 and 26/01, 16.00 €. |
| 10 | Passed | Delivery of 12/01: 3 subscribed, 2 delivered, "1 with change" (Luisa's eggs 0). |
| 11 | Passed | Co-producers owe 107.00 € (Luisa, after 9.50 € paid) and 16.00 €; BioGoods receives 123.00 €, Serrinha settled. The missing eggs do not change the amounts (shared risk). |
| 12 | Passed | K1 = 16.00 € (two baskets delivered on 12/01); K2 = 132.50 € / 2 = 66.25 €. PT/EN switch works. |

**Second run, by hand (13/12, evening).** A group member then ran all 12 steps again by hand, in their own browser, on
a new empty local database with the account emails of the published site (`admin@fair.pt`, `gestor@amap.pt`,
`sofia@amap.pt`, `daniel@amap.pt`, `luisa@amap.pt`, plus `rui@amap.pt` as the second co-producer). Differences: the
period kept 12 dates (29/06 removed while it was a draft), and step 2 was redone by script after F5 (a family and a
type typed wrongly could not be corrected). Every step passed, F1 included (farms added with their email at once).
Results: Luisa 108.50 € (BioGoods 99.00 € in 6 instalments of 16.50 €, first paid with the Stripe test card;
Serrinha 9.50 € paid in cash); second co-producer 16.00 €; K1 = 16.00 €; K2 = (108.50 + 16.00) / 2 = 62.25 €; the
PT/EN switch works.

**Findings for the Sprint 2 backlog**
- **F1 (defect, US2):** adding a farm with its contact email in one go is refused (step 4); **fixed on 13/12** after the
  review (the farm is linked first, then its email is saved; 2 new tests).
- **F2 (minor, US3):** the period-offer screen shows unit codes ("1 DOZEN", "1 KG") instead of "1 dúzia", "1 kg".
- **F3 (question):** a delivery dated 12/01/2027 could be recorded on 13/12/2026, before its date.
- **F4 (question for Sprint 2 Planning):** a co-producer whose last delivery is 26/01 still pays monthly instalments
  until 12/06, because instalments follow the period, not the deliveries subscribed.
- **F5 (gap, US1):** product families and types cannot be renamed or deleted, in the screen or in the API (only
  created and listed). They are shared by all farms (decision A7 of US1), so a typing mistake made by one farm (for
  example a family typed as "´legumes") stays visible to every farm. The FAIR administrator may create them through
  the API (checked on 13/12: 201), but the FAIR screen has no option for it; today only farm people create them, from
  the product form.
  **For Sprint 2:** the domain model stays as it is (families and types common to all farms). Two items go to the
  backlog: (1) families and types can be renamed and deleted (deleting one that a product still uses must be refused);
  (2) the FAIR screen lets the administrator create, rename and delete families and types.

**Email test (after the 12 steps).** The local server was then set to send through Resend (the same SMTP path as the
published site; free plan, sender `onboarding@resend.dev`, which may only send to the account owner's address). A
third test farm was given that address as its contact, and the manager created and opened a second period,
01/07–31/12/2027, every 4 weeks on Tuesday. Result: the email arrived in the inbox with the 7 dates (13/07 … 28/12);
the screen showed "1 of 3 producers notified by email" and named the two farms whose email failed (Resend refused
their `.test` addresses), and the period opened anyway. So the sending and the reporting of failures both work.
