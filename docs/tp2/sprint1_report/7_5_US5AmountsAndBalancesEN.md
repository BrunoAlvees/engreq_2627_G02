# 7.5 US5 – Amounts to Pay and Receive, with Balances (report section draft)

**Owner:** Bruno · **Status:** draft written by the hpserver agent (Claude Code) on 09/12; reviewed by Bruno on 10/12
against `main` (T6 access rule, payment options D14, US7).
The story map and the prioritisation rationale are **proposals**: the group decides them (plan, decisions D3 and D4).
Built with the story mapping steps of classes TP6/TP7 (frame → big picture → explore → slice) and MoSCoW (D4).
Details and sources: [US5 story file](../../../_bmad-output/implementation-artifacts/us5-amounts-and-balances.md);
activity diagram in section 6.4.

## User Story

| | |
|---|---|
| **User story** | As an AMAP Manager I want to trigger the calculation of the amounts to be paid by the Co-producers and of the amounts to be received by the Producers, taking into account the subscriptions and the payments made. The calculation must consider the balances carried over from previous periods. |
| **Owner** | Bruno |
| **Description** | For an open subscription period, the AMAP Manager triggers the calculation and gets one **account statement** per Co-producer (amount to pay) and one per Producer (amount to receive): previous balance, value subscribed in the period, payments made and final balance. The final balance is carried to the next period of the same AMAP. It uses the subscriptions and payments of US4 and the reference prices of the catalogue (US1); US7 reads the same subscriptions for its KPIs. |

## Story Map – proposal

### Frame (TP7, step 1)

| | |
|---|---|
| **What** | Calculating, per subscription period, what each co-producer owes and each producer is owed, with balances carried between periods |
| **Who** | **AMAP Manager** (triggers the calculation and reads the statements) · Co-producers and Producers are the holders of the statements (they read them in later increments) |
| **Why** | Today AMAPs keep these accounts in spreadsheets (TP1 SRS, section 1.3); the AMAP Porto manager has to work out by hand who paid what to which producer and what is left from the previous period |

### Backbone, tasks and slices (TP7, steps 2 to 4)

| | 1. Choose the period *(AMAP Manager)* | 2. Calculate *(AMAP Manager / System)* | 3. Read the statements *(AMAP Manager)* | 4. Follow up the payments *(Co-producer, Producer)* |
|---|---|---|---|---|
| **MVP** | Choose one of the AMAPs the manager manages (T6) and an open period | Period amount = subscribed quantity × reference price · deduct payments made · carry the previous period's final balance · recalculate after new payments (later calculated periods follow) | Two tables, to pay by co-producer and to receive by producer, with previous balance, period amount, payments, final balance, status and totals | — |
| **MVI1** | — | Statements kept in PostgreSQL (after US4 is in `main`) | Breakdown of a co-producer's amount by producer (TP1 FR-31) | Co-producer sees their own statement; producer sees the summary of payments received (FR-33) |
| **MVI2** | — | — | Export of the statements (e.g. CSV) | Payment request sent to each co-producer (FR-31) · late-payment notices (FR-33, needs the instalment due dates of US3/US4) |
| **Backlog** | — | Extras, weighed products and compensated missing items in the amount (FR-31, depends on domain model open question 2) | — | Centralised online payment split among producers through a licensed provider (FR-32) |

**Exceptions and details explored (TP6, "Explore"):** a draft period (no subscriptions yet) · the previous period
not calculated yet · a period opened between two calculated ones · new payments after the calculation · a
co-producer who paid more than due (credit) · a holder with a balance but no subscription in the new period · a
co-producer subscribing from several producers · a quantity × price with half cents · invalid data coming from US4.

**Outcome of the MVP slice:** at the end of Sprint 1 the AMAP Manager knows, for each period, how much each
co-producer still has to pay and each producer still has to receive, without a spreadsheet.

## Prioritisation Rationale – proposal (MoSCoW)

- **MVP (Must).** It is the brief's story; US7 (KPIs K1 and K2) reads the same subscriptions, and K5, in the backlog, would use the payments of US5.
  In TP1 the matching requirements are *Must* (FR-31 calculate the amount, FR-33 track payments). The MVP keeps only
  what the brief asks: subscriptions, payments made and carried balances. Recalculation is in the MVP because
  payments keep coming in after the first calculation and the carried balances must stay right. Effort: medium
  (pure calculation functions, one resource with POST and GET, one screen). Restricting it to the AMAP's managers
  moved into the MVP once T6 was in `main` (09/12): the statements say what each person owes or is owed.
- **MVI1 (Should).** Persistence depends on US4 being in `main`. The breakdown by producer and the views of co-producers and producers are valuable but a first
  period can be managed by the manager alone.
- **MVI2 (Could).** Payment requests and late-payment notices need notifications and the instalment due dates
  (US3/US4 payment options), which are not in the brief's US5.
- **Backlog (Won't, this sprint).** Variable amounts (extras, weighing, compensations) contradict the group's
  decision for Sprint 1 that delivery differences do not change the amounts (plan Q3, risk sharing); centralised
  online payment (FR-32) needs a payment provider, outside the MVP.

## Acceptance Criteria

Each criterion has at least one automated test (`app/backend/tests/accountStatement.test.ts`, 23 tests; access in
`tests/access.test.ts`).

1. **AC1** The AMAP Manager triggers the calculation of an open period; the answer (201) has one account statement per Co-producer and one per Producer with a subscription in that period.
2. **AC2** The period amount is Σ subscribed quantity × reference price, in euro cents (rounded per line); a co-producer's subscriptions to several producers add up.
3. **AC3** Payments made are deducted: final balance = previous balance + period amount − payments; paying more leaves a negative balance (credit).
4. **AC4** The final balance of each holder in the previous open period of the same AMAP is its previous balance; a holder with a non-zero balance and no new subscription still gets a statement.
5. **AC5** Delivered quantities (US6) do not change any amount.
6. **AC6** Each Producer's statement has the value subscribed from it and the payments on its subscriptions.
7. **AC7** The manager can read the statements of a period (200); before the first calculation the lists are empty; an unknown period is 404.
8. **AC8** 409 when the period cannot be calculated: it is a draft, or the previous open period was not calculated.
9. **AC9** Calculating again replaces the period's statements without duplicates (200) and recalculates in order the later periods already calculated.

Only a manager of the period's AMAP calculates and reads the statements (task T6): another AMAP's manager, a farm, a
co-producer and the FAIR administrator get 403, and without a session 401 (`access.test.ts`).

## Assumptions

| # | Assumption | Status |
|---|---|---|
| A1 | Subscriptions and payments are read through a port with only the fields US5 needs, until US4 (Jakub) is in `main` | Provisional, technical |
| A2 | **Who receives the money.** Each payment of a Subscription counts for the producer of that subscription (domain model D15), so the producer's statement shows what it was paid. Whether the co-producer pays the producer directly or pays the AMAP, which then pays the producers, is still an **open question for the client** (domain model, open question 1; TP1 FR-32 proposes a single payment split among producers by a payment provider). The answer does not change the amounts: it only changes who collects the money, which Sprint 1 does not record | Confirmed by Bruno (08/12); client question still open |
| A3 | Only open periods are calculated; a draft has no subscriptions | Provisional |
| A4 | The previous period is the open period of the same AMAP with the closest earlier start; it must be calculated first | Provisional |
| A5 | A period can always be recalculated; the later periods already calculated are recalculated in order with the new balances | Confirmed by Bruno (08/12) |
| A6 | Statements are kept in memory until US4 is in `main`, then in PostgreSQL | Provisional, technical |
| A7 | The payment option of the offer (when the co-producer pays: upfront, monthly in instalments or at each delivery, domain model D14) does not change the amount due in the period, only when it is paid; due dates and late payments stay out | Provisional |

## Screenshots

To add (Playwright is not installed in the project, so the images were not taken automatically). Each goes in
`docs/tp2/sprint1_report/img/`, with sample data, once US4 feeds the calculation:

1. `us5_accounts_before.png`: screen "Contas e pagamentos" with an AMAP and an open period chosen, before the
   calculation (message "Este período ainda não foi calculado" and the button "Calcular valores").
   *Figure 7.5.1: choosing the period to calculate.*
2. `us5_accounts_statements.png`: after "Calcular valores", the tables "A pagar pelos coprodutores" and "A receber
   pelos produtores" with previous balance, period amount, payments, final balance, status and totals; ideally one
   co-producer with a credit and one producer still to receive.
   *Figure 7.5.2: account statements of a period, with balances carried from the previous period.*
3. `us5_accounts_409.png` (optional): the message shown when the previous period was not calculated yet.
   *Figure 7.5.3: the previous period must be calculated first.*
