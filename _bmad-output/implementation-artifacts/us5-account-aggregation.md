# US5 (Sprint 2): account aggregation, with the AMAP as intermediary

**Owner:** Bruno · **Branch:** `us5-account-aggregation` (from `main`, 26/12) · **Sprint:** 2 · **Due:** 03/01/2027
**Status:** draft. Acceptance criteria are **proposals** until the client answers the questions below; no code yet.
**Continues:** [US5 of Sprint 1](us5-amounts-and-balances.md) (calculation and carried balances, in `main`).
**Touches:** US4 payments (Jakub): a payment is today recorded on one Subscription, so it belongs to one producer.

## What the brief adds (version 2.0 of 22/12, section 1.3, US5)

> O mecanismo de pagamento deve permitir a agregação de contas, na qual a AMAP funciona como intermediário, isto
> permite reduzir os pagamentos a realizar pelos coprodutores e pela AMAP aos produtores.

The payment mechanism must allow accounts to be aggregated, with the AMAP as intermediary, which reduces the number
of payments made by the co-producers and by the AMAP to the producers. The rest of US5 is unchanged.

## Sources

| Source | What it gives |
|---|---|
| Brief v2, US5 | The sentence above |
| TP1 need N8 (client, 23/09) | "Reduce the number of payment transactions when there are several producers and co-producers" |
| TP1 FR-31, FR-32, FR-33 | Amount per co-producer broken down by producer; one payment per co-producer for several producers; payments received by each producer |
| TP1 NFR-19 (validated, E-8) | The **system** does not hold the co-producers' money (PSD2); the split is done by a licensed payment provider |
| TP1 NFR-20 (group decision C6) | The **solution** is not a commercial intermediary between producer and co-producer (AMAP Charter of Principles) |
| Interview E-8 (10/11), 1.2 | The client accepted collecting through a provider (such as Stripe) and distributing to the producers |
| TP2 domain model, open question 1 | "Do co-producers pay the producer or the AMAP, which then pays the producers?" Now answered by the brief: the AMAP |
| US5 Sprint 1, assumption A2 | Each payment counts for the producer of its subscription. **No longer holds** with aggregation |

## What exists today and what is missing

| Part | Today (`main`) | With aggregation |
|---|---|---|
| Amount a co-producer owes | Already one figure per co-producer and period, adding all producers | Same |
| Amount a producer is owed | Already one figure per producer and period, adding all co-producers | Same |
| Who a payment is made to | One Subscription, so one producer (D15, D16) | The AMAP, for the co-producer's whole period |
| What a producer has received | The payments on its subscriptions | What the AMAP paid to it |
| The AMAP's own account | Does not exist | Collected from co-producers, paid to producers, and the difference |

With C co-producers who each subscribe to P producers, there are up to C × P payments today. With aggregation there
are C payments to the AMAP and P payments from the AMAP.

## Questions for the client, with the assumption used if there is no answer

| # | Question | Provisional assumption (group decision, to record in the report) |
|---|---|---|
| Q-US5-1 | The brief makes the AMAP the intermediary; TP1 NFR-19 and NFR-20 (validated in E-8) say the system does not hold money and is not a commercial intermediary. Does the **AMAP** receive and pay in its own account, while the system only calculates and records? | Yes. NFR-19 and NFR-20 stay: they are about the system, not about the AMAP |
| Q-US5-2 | Is aggregation the only way to pay, or does each AMAP choose (NFR-24, rules per AMAP)? The brief says "deve permitir" | Each AMAP chooses; payments made to a producer in Sprint 1 keep counting |
| Q-US5-3 | When does the AMAP pay the producers: only what it has already collected, or the full amount due? | The calculation shows the amount due to each producer; the manager records what was actually paid |
| Q-US5-4 | A co-producer has a credit from one producer and a debt to another. Do they cancel out? | Yes, as in the co-producer's statement today |
| Q-US5-5 | Does the AMAP keep any amount (fee, costs)? | No |

## Proposed acceptance criteria

| # | Criterion | Source |
|---|---|---|
| AC10 | The calculation gives, per co-producer, **one** amount to pay to the AMAP for the period (all producers added, previous balance included) | Brief v2; FR-32 |
| AC11 | The calculation gives, per producer, **one** amount the AMAP pays to it (all co-producers added, previous balance included) | Brief v2; FR-33 |
| AC12 | The manager records a payment from a co-producer to the AMAP and a payment from the AMAP to a producer; both are deducted in the next calculation | Brief v2 ("pagamentos realizados") |
| AC13 | The calculation shows the AMAP's account for the period: collected, paid to producers, and the difference, carried to the next period | Brief v2 ("AMAP funciona como intermediário"); brief US5 ("saldos que transitam") |
| AC14 | The screen shows how many payments the period needs with aggregation and how many it would need without it | Brief v2 ("permite reduzir os pagamentos") |
| AC15 | Payments recorded on a subscription in Sprint 1 still count, so no balance changes when aggregation is turned on | Existing data (US4) |

AC1 to AC9 of Sprint 1 stay.

## Impact to agree with the group before coding

- **Domain model:** a payment to the AMAP and a payment from the AMAP to a producer are not the `Payment` of a
  `Subscription` (D16). Either a new class or a change to `Payment`; the AMAP gets an account statement (D13 allows
  only CoProducer or Producer). Bruno owns the domain model.
- **US4 (Jakub):** the Stripe checkout pays one subscription. One payment for the whole period changes his screen
  and service. To decide with him; out of this story unless the group says otherwise.
- **Persistence:** statements are still in memory (backlog B-07). Aggregation adds stored payments, so B-07 should
  be done with it.
- **Report:** activity diagram 6.4 and section 7.5 (Bruno); NFR-19 and NFR-20 in section 8 after Q-US5-1.
