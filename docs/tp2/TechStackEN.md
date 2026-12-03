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

Code and how to run it: [`app/README.md`](../../app/README.md).
