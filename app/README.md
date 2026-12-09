# FAIR-AMAP: code (TP2)

**Live:** https://fairamap.b-host.me (every push to `main` with passing tests is deployed automatically, see [infra/deploy](../infra/deploy/README.md)).

Stack (proposal for decision D5, see [TechStackEN.md](../docs/tp2/TechStackEN.md)):
TypeScript · Node + Express (REST API) · React + Vite · PostgreSQL + Prisma · Vitest + Supertest.

## First time

Needs [Node.js 22+](https://nodejs.org) and [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```
cd app
npm install
copy backend\.env.example backend\.env
npm run db:up
```

## Accounts (sign-in, task T6)

Every screen needs a signed-in person. There is no sign-up in Sprint 1: accounts are created with a script from a JSON
file **that is never committed** (the repository is public). Copy `backend/accounts.example.json` to
`backend/accounts.json` (ignored by git), put real names and emails, then:

```
npm run db:up
npm run prisma:migrate -w backend
npm run accounts:create -w backend -- accounts.json
```

Each new person gets the file's `"password"` (one for everyone, or per person) or else a random password, printed
once. Running it again only adds missing roles.
A farm's first person gets the farm's FarmRole "Gestão" (every permission). On the server:
`docker compose -f docker-compose.prod.yml exec -T backend node dist/scripts/createAccounts.js < accounts.json`.
Who may do what is in `backend/src/access/policy.ts`; a new route that changes data needs a rule there.

## Every day

| Command (inside `app/`) | What it does |
|---|---|
| `npm run db:up` / `npm run db:down` | Start / stop PostgreSQL (port 5433) |
| `npm run dev:backend` | API on http://localhost:3000 (`/api/health`) |
| `npm run dev:frontend` | Web app on http://localhost:5173 (calls `/api` on the backend) |
| `npm test` | Backend tests (Vitest + Supertest) |
| `npm run build` | Compile backend and frontend |

## Where things go

| Folder | Contents |
|---|---|
| `backend/src/domain/` | Domain classes and types, same names as the [domain model](../docs/tp2/diagrams/domainModel/DomainModelTP2EN.md) |
| `backend/src/routes/` | REST resources, one router per resource |
| `backend/prisma/schema.prisma` | Database tables, added story by story (`npm run prisma:migrate -w backend`) |
| `backend/tests/` | One test (at least) per acceptance criterion |
| `frontend/src/` | React screens |
