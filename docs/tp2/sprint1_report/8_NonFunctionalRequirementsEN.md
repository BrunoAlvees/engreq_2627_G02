# 8 Non-Functional Requirements (report section draft)

**Owner:** Jakub (plan item R8) · **Status:** draft of 13/12, To be
checked by each US owner before it goes into the report.
**Sources:** the 24 NFRs of the TP1 SRS ([RNF_AtributosQualidadeEN.md](../../tp1/requirements/RNF_AtributosQualidadeEN.md)),
the code in [app/](../../../app/README.md), the story files in `_bmad-output/implementation-artifacts/`, section 4
(architecture) and the [persona walkthrough of 09/12](../PersonaTestSprint1EN.md).

The TP1 SRS has 24 non-functional requirements. The group did not pick a subset for Sprint 1 (plan decision D7 stayed
open); each user story took the NFRs that touched it, and the access rules (task T6) took security. The table gives,
for each NFR, its ISO/IEC 25010:2011 characteristic, how far Sprint 1 met it and the evidence. NFR-18 to NFR-24 are
design and business constraints: for them the question is whether the implementation **respects** them.

**Status:** **Met** · **Partly** (part done, the rest planned) · **Not yet** (nothing in Sprint 1) ·
**Respected** (constraint followed by the design).

## 8.1 NFRs and how they were addressed

| NFR | Requirement (short) | ISO 25010 | Status | How it was addressed in Sprint 1 (evidence) |
|---|---|---|---|---|
| NFR-01 | Responsive web app, nothing to install, PWA on the home screen | Portability (installability); Usability | Partly | Runs in any browser at https://fairamap.b-host.me, nothing to install. Every screen has phone layouts (CSS `@media` rules in each screen; Figure 7.6.4 shows US6 on a phone). The PWA (home screen install and its guide) is not built yet. |
| NFR-02 | Frequent tasks quick (co-producer cycle ≤ 10 min, producer tasks ≤ 2 min) | Usability (operability) | Partly | Screens designed to save steps: US4 has one form for every farm of the period; US3 applies an item to "All dates" at once; US6 starts each delivered quantity from the subscribed one, so the producer only types what changed. Persona walkthrough 09/12, done by AI agents with the profiles of the TP1 interviewees (not real users): producer offer in about 2 minutes (US3). Not yet timed with real users. |
| NFR-03 | WCAG 2.1 level AA | Usability (accessibility) | Not yet | Form fields have labels (base components in `app/frontend/src/ui/`), but no accessibility audit was done. |
| NFR-04 | Authentication; each role sees only the data it needs | Security (confidentiality, authenticity) | Partly | Sign-in with a session cookie (httpOnly, SameSite=Lax); passwords stored only as scrypt hashes. Every request passes one table of rules (`app/backend/src/access/policy.ts`): no session = 401, wrong role, AMAP or farm = 403. Tests: `access.test.ts`, plus a refusal test in every story (e.g. `subscription.test.ts`: "refuses a co-producer of another AMAP, the manager and someone without a session"). A producer sees only the co-producers who subscribed to their farm (US6, `delivery.test.ts`). Gap: some read-only lists are still open to any signed-in person (backlog). |
| NFR-05 | Encrypted communications (HTTPS/TLS) | Security (confidentiality) | Met | The app is published only through a Cloudflare tunnel with HTTPS, without opening ports on the router (section 4). The session cookie is marked Secure on HTTPS (`access/cookies.ts`). Payments go to Stripe over HTTPS. |
| NFR-06 | Allergies as health data: consent, limited visibility | Security (confidentiality) | Not yet | Sprint 1 stores no allergy data (allergies are in the backlog, FR-19), so no health data is at risk yet. |
| NFR-07 | Audit log of changes to orders, deliveries and payments | Security (accountability) | Not yet | Not built. Only the time of each balance calculation is kept (US5, `calculatedAt`). |
| NFR-08 | GDPR compliance possible | Security; Functional suitability (compliance) | Partly | Personal data kept to the minimum (name, email, roles). The accounts file with real names is never committed (the repository is public); secrets (database, SMTP, Stripe keys) only in server environment files. Retention and erasure rules are not built. |
| NFR-09 | Up to 200 co-producers per AMAP, several AMAPs | Performance efficiency (capacity) | Partly | Several AMAPs in one installation: met (see NFR-22). The 200 co-producers were not load-tested. |
| NFR-10 | Main pages in ≤ 2 s for 95% of requests | Performance efficiency (time behaviour) | Not yet | Not measured in Sprint 1. |
| NFR-11 | Available at distribution times and the last 3 days of a period; daily backup | Reliability (availability, recoverability) | Partly | A commit is published only if its tests pass in the CI; if they fail, the site keeps the previous version (`infra/deploy/README.md`). `/api/health` shows the version in production. No daily database backup yet. |
| NFR-12 | Collection confirmation works with a weak network | Reliability (fault tolerance) | Not yet | Collection confirmation itself is not in Sprint 1 (backlog B-17), so offline work was not needed yet. |
| NFR-13 | Interface in European Portuguese and English | Usability; Portability (adaptability) | Met | Every screen keeps its texts in PT and EN (`messages.ts` per screen) and follows the PT/EN switch; Portuguese by default. The emails to the producers are in Portuguese. A new language is one more column in each `messages.ts`. |
| NFR-14 | Euros, dd/mm/yyyy, Portuguese time zone | Functional suitability (correctness) | Met | Money is a domain type in integer cents with currency EUR (`domain/types.ts`), so no rounding errors. Dates are a `CalendarDate` with no time zone, shown as dd/mm/yyyy in both languages (`domain/calendarDate.ts`). |
| NFR-15 | Notifications by email (and push when turned on) | Compatibility (interoperability) | Partly | Opening a period sends an email to each farm that supplies the AMAP, by SMTP through Resend (US2, `email.test.ts`). Push needs the PWA (backlog B-13). |
| NFR-16 | Export to CSV/XLSX | Compatibility (interoperability) | Not yet | Planned for MVI2 (backlog B-15, statements of US5). |
| NFR-17 | Licensed payment provider able to split one payment | Compatibility (interoperability) | Partly | Stripe Checkout in test mode (card, MB WAY, Multibanco) for the US4 payments (`payments/stripeGateway.ts`). Each payment is for one farm's subscription, but every payment goes to the platform's single Stripe account: nothing is paid out to the farm. Paying each farm directly, and one payment split among farms, is in the backlog (FR-32). |
| NFR-18 | No invoices | Constraint | Respected | The app issues no invoices. The US5 statements show amounts and balances only. |
| NFR-19 | Never hold co-producers' money (PSD2) | Constraint | Partly | The co-producer pays on Stripe's own Checkout page, so the platform stores no card data. Only test keys are used (with a live key payments stay off), so no real money is held in Sprint 1. With live payments, however, the money would reach the platform's Stripe account, which NFR-19 forbids: before any live payment, a provider that pays each farm directly is needed (e.g. Stripe Connect; FR-32, see NFR-17). Payments made outside the app (cash, transfer) are only recorded by the AMAP Manager (US4). |
| NFR-20 | Not a commercial intermediary | Constraint | Respected | Prices are the producers' reference prices from their catalogue (US1); the platform adds no margin. |
| NFR-21 | FAIR pricing model (fee + percentage) | Constraint | Not yet | No fee is charged in Sprint 1 (pilot almost free). |
| NFR-22 | Multi-AMAP, each AMAP's data separate | Functional suitability; Security | Met | Every period, subscription and statement belongs to one AMAP, and the access rules check the AMAP on each request. Tests: `subscriptionPeriod.test.ts` ("kept apart from other AMAPs", "another AMAP may have a period on the same days") and `access.test.ts` (a manager runs only their own AMAP). |
| NFR-23 | Maintainable by FAIR over time | Maintainability | Partly | Code names follow the domain model and glossary (section 5); every acceptance criterion has an automated test; CI on each push; READMEs for setup and deploy; only free technologies (section 4). |
| NFR-24 | Differences between AMAPs and producers by configuration | Maintainability (modifiability) | Met (Sprint 1 scope) | Set by each AMAP or farm, with no code: period length, delivery dates (one by one or repeated) and subscription deadline (US2); payment options and instalments per farm offer (US3); farm roles with their own permissions (T6). |

## 8.2 Examples from Sprint 1

1. **Security (NFR-04).** To make sure each person reaches only their own AMAP's data, every request passes one table
   of rules before it reaches the data. When a co-producer of another AMAP tries to subscribe to an AMAP Porto period,
   the API answers 403 and saves nothing. An automated test checks this for every story.
2. **Two languages (NFR-13).** One group member does not speak Portuguese, and the client is Portuguese. So every
   screen has a PT/EN switch, opens in Portuguese, and keeps both texts side by side. The texts have a TypeScript type
   that needs every key in both languages, so a text missing in English does not compile.
3. **Correct money (NFR-14).** To avoid errors such as 0,1 + 0,2 ≠ 0,3 in the amounts to pay (US5), money is
   always kept in whole cents of euro, from the catalogue price (US1) to the balances.
4. **Several AMAPs on one platform (NFR-22).** The tests create a second AMAP ("AMAP Lisboa") and check that its
   periods may use the same days and that it never sees AMAP Porto's periods.
5. **Not holding money (NFR-19).** The co-producer pays on Stripe's Checkout page, so card data never reaches our
   server. If Stripe is not configured, paying answers 503 and the rest of the platform still works. Sprint 1 uses test keys
   only: live payments wait until each farm is paid directly (NFR-17).
6. **Less work for the producer (NFR-02).** When recording a delivery (US6), each quantity starts from what was
   subscribed. The producer changes only the lines that differ (more, less or 0) and saves the whole date at once.
7. **Safe releases (NFR-11).** Each push to `main` runs the tests; a commit with a failing test is never published,
   and the site keeps the last version that passed.

## 8.3 For Sprint 2

- **NFR-11:** a daily database backup, and a restore that has been tried once.
- **NFR-10 and NFR-09:** measure page times with about 200 co-producers in one AMAP.
- **NFR-04:** close the read-only lists that any signed-in person can still read.
- **NFR-07:** record who changed a subscription, a delivery or a payment, and when.
- **NFR-17 and NFR-19:** pay each farm directly through the payment provider (FR-32) before any live payment.
- **NFR-01 and NFR-15:** PWA and push notifications (B-13). **NFR-16:** CSV export (B-15).
- **NFR-03:** an accessibility check of the main screens (e.g. with the browser's Lighthouse).
