# Code review: US2 no-overlap rule (Q-US2-3), branch `us2-period-overlap`

**Date:** 09/12/2026 · **Reviewer:** Liane (US2 owner), with `bmad-code-review` (Claude Code) · **Diff:** `main` (6d489af) ... `us2-period-overlap` (dfb7ae5), 7 files, +91 / −16
**Mode:** full, against [us2-subscription-period.md](us2-subscription-period.md) · **Layers:** Blind Hunter, Edge Case Hunter, Verification Gap, Acceptance Auditor (all four reported)
**Result:** 0 decisions · 6 patches · 2 defer · 11 rejected. All 6 patches applied on 09/12 (`npm test` → 144 passing). Approval to merge into `main` still needs another member (D9).

## Review Findings

### Patch

- [x] [Review][Patch] The AI log and the story file give different test totals ("4 new tests (120 passing)" vs "142 tests passing" after rebasing on `main` with T6) [`docs/tp2/ai-usage-log.md`, last line] — source: all four layers
- [x] [Review][Patch] No test that an **open** period also blocks an overlap; every overlap test compares against draft periods, so narrowing `refuseOverlap` to drafts would pass unnoticed [`app/backend/tests/subscriptionPeriod.test.ts`, Q-US2-3 block] — source: verification-gap+acceptance-auditor+blind-hunter
- [x] [Review][Patch] No test for a change that moves only the **start** back onto an earlier period (only the end direction is tested) [`app/backend/tests/subscriptionPeriod.test.ts`, Q-US2-3 block] — source: edge-case-hunter+blind-hunter
- [x] [Review][Patch] AC3 test title still says "another period may use the same date", but the second period now belongs to another AMAP [`app/backend/tests/subscriptionPeriod.test.ts:179`] — source: acceptance-auditor+verification-gap
- [x] [Review][Patch] The PATCH test title "may keep or move inside its own days" does not match its last call, which makes the period longer (it checks that a period does not clash with itself) [`app/backend/tests/subscriptionPeriod.test.ts`, Q-US2-3 block] — source: acceptance-auditor+blind-hunter
- [x] [Review][Patch] Report 7.2 still calls Q-US2-6 "an open question for the US4 owner and the group"; the story file now says it was passed to the US4 owner on 09/12 [`docs/tp2/sprint1_report/7_2_US2SubscriptionPeriodEN.md:63`] — source: blind-hunter

### Defer

- [x] [Review][Defer] Periods created before this rule may already overlap in the deployed database; then any date change to either period returns 409, even one that shrinks the overlap [`app/backend/src/domain/subscriptionPeriod.ts:126`] — deferred: unverified (medium if true); settle it by listing each AMAP's periods on `fairamap.b-host.me` and checking for shared days — source: edge-case-hunter+blind-hunter
- [x] [Review][Defer] Report 7.2 still says "criteria AC1 and AC6 have automated tests; the others are added in the next steps" [`docs/tp2/sprint1_report/7_2_US2SubscriptionPeriodEN.md:67`] — deferred: pre-existing, not caused by this change; update when 7.2 gets the final US2 status — source: blind-hunter

### Rejected

- Check-then-act race: two managers of the same AMAP creating overlapping periods at the same instant could both pass (also the commit claim "cannot overlap" with no database constraint) — `low`: one manager per AMAP makes it unlikely; the fix (PostgreSQL exclusion constraint or a serialisable transaction) adds complexity; already recorded as a known limit in the story file (edge-case-hunter, acceptance-auditor, blind-hunter).
- Q-US2-3 and P1–P7 decided by the owner instead of the group/client — fix edits the spec under review; the owner's decision is recorded as such, not as the group's (acceptance-auditor, blind-hunter).
- The overlap rule is not an acceptance criterion (AC1–AC7) — fix edits the spec under review (acceptance-auditor, blind-hunter).
- AC3's source column and step 1 still say "to confirm" — fix edits the spec under review (acceptance-auditor).
- Story status line does not name this branch; changed files not listed — fix edits the spec under review (acceptance-auditor, blind-hunter).
- Q-US2-7 still says "Group" — fix edits the spec under review (blind-hunter).
- Report 7.2 line 4 still says "proposals: the group decides them" — `false`: that line is about the story map and prioritisation (plan decisions D3, D4), not P1–P7 (blind-hunter).
- `DateRange.overlaps` has no unit test — `low`: the API tests cover shared first and last day, inside, around, back-to-back and both orders (blind-hunter).
- The text of the 409 message is not tested — `low`: the code is tested; the text is informative only (blind-hunter).
- The screen does not show which period clashes — `low`: the AMAP's periods are listed on the same screen; passing the dates needs new parameters in the message (blind-hunter).
- `err_PERIOD_OVERLAP` has no frontend test — `low`: the frontend has no test runner (existing defer of the US2 review) (verification-gap).
