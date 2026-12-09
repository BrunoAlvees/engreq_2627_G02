# Auto gates: Bruno's hpserver agent (task `fair-bruno`)

Stops (paragens) that need Bruno, and one line per agent run that changed something.
Branch: `us5-amounts-and-balances`. Bruno answers by WhatsApp; the answer is recorded here.

## Paragens

### P-1: US5 provisional assumptions to confirm (A2, A5)

- **Task:** T-A (US5) · **Opened:** 08/12/2026 · **Status:** resolvida 08/12/2026 18:33
- **Already done:** US5 implemented and reviewed (`bmad-code-review`), status `review`; see
  [us5-amounts-and-balances.md](us5-amounts-and-balances.md), sections "Assumptions" and "Code review".
- **What is missing:** Bruno's confirmation of two rules the sources do not settle:
  1. **A5 (recalculation):** a period can always be recalculated (e.g. after new payments), and the later periods
     already calculated are recalculated in order with the new balances. Alternative: refuse (409) once the next
     period is calculated, but then a period opened between two calculated ones can never be calculated.
  2. **A2 (who receives the payments):** each payment of a Subscription counts for that subscription's producer
     (D15), whether the money goes to the producer or through the AMAP (domain model open question 1).
- **What Bruno has to answer:** "A5 ok" / "A5 bloquear" and "A2 ok" / another rule. Nothing to do in the code if both are "ok".
- **Answer (WhatsApp, 08/12/2026 18:33):** A5 ok (cascade recalculation of the later calculated periods) and A2 ok
  (each payment counts for the subscription's producer). Recorded as confirmed in the story file; the assumption on who
  receives the money (domain model open question 1) written in report section 7.5 (09/12). No code change.

## Registo de execuções

| Date | Task | Result |
|---|---|---|
| 08/12/2026 | T-A US5 | Done: story file, domain + REST + 23 tests, manager screen `/accounts`, `bmad-code-review` (6 patches applied, 6 deferred), sprint-status `review`; P-1 opened (A2, A5) |
| 09/12/2026 | T-B US5 report | Done: activity diagram 6.4 and section 7.5 drafts (screenshots listed, Playwright not installed); P-1 recorded as resolved, A2/A5 confirmed in the story file |
