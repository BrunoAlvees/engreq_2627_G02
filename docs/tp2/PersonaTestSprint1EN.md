# Sprint 1 – Persona walkthrough of the demo script (09/12/2026)

**Purpose.** Check, before the Sprint Review on 13/12, whether the app solves the problem of each person on the
client side, using the demo script in [Sprint1PlanEN.md, section 2.2](Sprint1PlanEN.md). This is not a test of the
code (that is the automated tests); it asks "can this person do their job on the screen, and is it better than what
they do today?".

**How.** Six AI agents (Claude Code), each playing one persona built from the TP1 interviews, used the app in a
browser, only through the screens (no API, no code). Branch `p6-producer-amap` (main + P6, not merged), local
PostgreSQL, 09/12. A facilitator (Bruno, with Claude Code) did through the API only the steps that had no screen,
so the next personas could continue; those steps count as failures. The agents are not real users: this replaces
neither the client nor the lecturer, it only finds the obvious gaps early.

| Persona | Source | Played |
|---|---|---|
| FAIR administrator | interview 10/11, stakeholder S6 | Step 1 |
| Sofia Araújo, BioGoods (producer who manages the farm) | interview 29/09 | Steps 2 and 5 |
| Daniel, Quinta da Serrinha (small producer) | interview 06/10 | Steps 3 and 6 |
| AMAP Porto manager | interviews 06/10 and 10/11 | Steps 4, 10 and 11 |
| Rui, BioGoods field worker (fictional) | TP1 defence recommendation 6 | Read-only, harvest |
| Luisa Marques, co-producer | interview 06/10 | Step 7 |

## Result per demo step

| # | US | Result | What the persona said / saw |
|---|---|---|---|
| 1 | — | Passes | AMAP Porto created on `/periods` ("only for tests"). No FAIR registration (NIF, representative), out of Sprint 1 scope |
| 2 | US1 | Passes, with one gap | Catalogue of 4 products, 2 simple offers and the "Cabaz da quinta" with its composition in about 2 minutes. **Nothing can be edited or deactivated afterwards** (Sofia: "the basket changes with the season and I cannot change it") |
| 3 | US1 | Passes | About 3 minutes; sees only his own catalogue |
| 4 | US2 | **Fails** | Period and 3 dates created easily. **No screen to say which farms supply the AMAP and their email** (P6 has only the API). Opening needs a browser confirm dialog (could not be tested by the agent; to check by hand). After the facilitator linked the farms, the opening notified both (SENT, console email sender) |
| 5 | US3 | Passes | Sofia: the date grid with "All dates" "saves me work compared to Excel and WhatsApp" |
| 6 | US3 | Passes | Daniel: about 2 minutes, no blocking problem |
| 7 | US4 | **Fails** | No co-producer screen (US4 not built). Luisa: "today the Google Form is still better, at least I can order there" |
| 8 | US4 | Not run | Same reason |
| 9 | US6 | Not run | Not built |
| 10 | US5 | **Fails** | "Contas e pagamentos" in the menu does nothing (US5 is on an unmerged branch) |
| 11 | US7 | **Fails** | "Indicadores" does nothing (US7 not built) |

**Conclusion.** Today the cycle stops at step 4 for the manager and at step 7 for good. The producer side (US1, US3)
already solves part of Sofia's and Daniel's problem; the AMAP manager and the co-producer, who are the reason the
AMAP needs a platform, cannot yet do their job. The work that matters most until 13/12 is, in order: US4 (without
subscriptions there are no amounts, deliveries or KPIs), merging US5, US6, US7, and a small screen to link farms to
the AMAP (P6).

## Findings to act on in Sprint 1 (pass the criterion of section 2.2)

| # | Finding | Personas | Severity | Proposal |
|---|---|---|---|---|
| F1 | No screen to link a producer to the AMAP and set its email: the manager cannot trust the notification | Manager | Blocks US2 demo | Done 09/12: section "Produtores da AMAP" in `/periods` |
| F2 | Side menu buttons do nothing (every screen passes `onNavigate={() => {}}`) | All | Misleading | Done 09/12 |
| F3 | US1: products and offers cannot be edited or deactivated | Sofia | Blocks real use | Check against the US1 acceptance criteria; at least edit price and basket composition |
| F4 | The manager cannot see which producers were notified once the result message is gone, nor the producers' offers | Manager | Annoys | Show the notification result in the period detail |
| F5 | Producer/AMAP/period choice is lost on reload | Sofia, Daniel, Rui | Annoys | Remember the last choice (until T6) |
| F6 | Units shown as codes ("1 DOZEN", "1 KG") in `/offer`; "0.75" with a dot | Sofia, Daniel, Rui | Cosmetic | Use the same unit labels as the catalogue |
| F7 | Basket quantity fields keep the leading "0" ("01") | Sofia | Cosmetic | Select the field on focus or start empty |
| F8 | No success message after "Add" in catalogue and periods | Admin, Sofia, Manager | Cosmetic | Same feedback as the offer screen ("Oferta guardada.") |

## Inputs for Sprint 2 (not Sprint 1 failures)

- Field worker: harvest list per delivery date (baskets and kg per product, per AMAP), read-only, on the phone (K3).
- Sofia: copy an offer to another AMAP or to the next period; basket composition per date or season; exclusions per
  co-producer.
- Daniel: "payment before delivery" or a payment deadline per payment option; offer name per packaging.
- Luisa: summary of what she collects on each date and owes each producer; copy by email.
- FAIR administrator: AMAP registration with documents and authorisation; login and roles (T6) so each AMAP only
  sees its own data.
