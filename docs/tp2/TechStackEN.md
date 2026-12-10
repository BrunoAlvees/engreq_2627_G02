# Technology stack – proposal (decision D5)

**Proposed by:** Bruno Alves · **Date:** 03/12/2026 · **Status:** proposal, to confirm at Sprint Planning
**Brief:** technologies must be freely accessible (free of charge) and the API must follow REST.

| Part | Choice | Why | Free |
|---|---|---|---|
| Language | TypeScript | One language for frontend and backend, so every member can read all the code; types let us model domain types (Money, Quantity) instead of plain text (AGENTS.md, rule 2) | Yes (Apache 2.0) |
| Backend | Node.js + Express | Small and simple framework for a REST API; widely documented | Yes (MIT) |
| Frontend | React + Vite | Most used UI library; Vite gives a fast dev server | Yes (MIT) |
| Database | PostgreSQL | Relational: the domain model is mostly associations (offers, subscriptions, payments) | Yes (PostgreSQL licence) |
| Data access | Prisma | Schema file close to the domain model; migrations | Yes (Apache 2.0) |
| Tests | Vitest + Supertest | Automated tests of the REST API for each acceptance criterion | Yes (MIT) |
| Local database | Docker | Same PostgreSQL for every member with one command | Docker Desktop free for education |
| Email (added 09/12) | SMTP through Resend (`smtp.resend.com`), sent from `noreply@b-host.me` (domain verified with SPF and DKIM), with the nodemailer library; the API key is set only on the server (`app/.env.prod`), never in the repository. Without SMTP settings the emails are printed in the server log (development and tests) | US2 must notify the producers by email (TP1 NFR-15). Resend's free plan (100 emails a day, 3,000 a month) is far above what one AMAP sends; plain SMTP keeps the app free to move to another provider by changing settings only | Yes (Resend free plan; nodemailer MIT-0) |
| Payments (added 10/12) | Stripe Checkout in **test mode** (sandbox "FAIR-AMAP"), called through its REST API with the built-in `fetch` (no SDK); methods: card (with Apple Pay and Google Pay), MB WAY and Multibanco reference. The test key is set only on the server (`STRIPE_SECRET_KEY`), never in the repository; a live key is refused, and without a key paying is off | US4: the co-producer chooses how to pay (interviews 10/11: the client accepts a provider such as Stripe). Stripe's hosted page means the platform never handles card data; MB WAY and Multibanco are what Portuguese co-producers use | Yes in test mode (free account, no monthly fee). Real payments would have a fee per transaction, so going live is a decision for the client, not part of the MVP |
| Hosting (added 09/12) | A member's home PC used as a server (Docker Compose: PostgreSQL, API, nginx), published at https://fairamap.b-host.me through a Cloudflare Tunnel (HTTPS, NFR-05; no open ports on the home router); automatic deploy when the CI passes on `main` ([infra/deploy](../../infra/deploy/README.md)) | Zero cost and enough for the MVP and the AMAP Porto pilot. Limits: the site depends on the home power and internet, it is one machine with no redundancy, and database backups are manual; a managed host is backlog | Yes (own hardware; Cloudflare Tunnel free plan) |

Code and how to run it: [`app/README.md`](../../app/README.md).
