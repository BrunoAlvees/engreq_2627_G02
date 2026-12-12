# 4 Architecture and Technologies (report section draft)

**Owner:** Liane (tasks T4 and R4) · **Status:** done (12/12/2026). The diagram shows the solution as built in `main` on 12/12.
**Sources:** [code](../../../app/README.md) (`app/backend/src/server.ts`, `app/docker-compose.prod.yml`,
`app/frontend/nginx.conf`), [TechStackEN.md](../TechStackEN.md) (decision D5), [deploy](../../../infra/deploy/README.md),
TP1 defence recommendation 5 ("a component diagram made sense": application, services, database and external
systems such as the payment provider and notifications).
**Files:** [editable diagram (draw.io)](../diagrams/componentDiagram/ComponentDiagramTP2EN.drawio) ·
[image](../diagrams/componentDiagram/ComponentDiagramTP2EN.png)

## 4.1 Component Diagram

![FAIR-AMAP component diagram, Sprint 1](../diagrams/componentDiagram/ComponentDiagramTP2EN.png)

*Figure 4.1 – UML component diagram of FAIR-AMAP at the end of Sprint 1.*

FAIR-AMAP is a web application with three parts built by the group (web app, web server, REST API), one database and
three external systems. Every user (AMAP Manager, Producer, Co-producer, FAIR Administrator) uses the same web app in
a browser, on a computer or a phone.

| Component | Responsibility | User stories |
|---|---|---|
| **Web app** (React + Vite) | Screens, in Portuguese and English (NFR-13). It holds no business rules: every rule is checked by the REST API | US1–US7, T6 |
| **Web server** (nginx) | Serves the built web app and forwards every `/api` request to the REST API, so the browser sees a single address | — |
| **REST API** (Node.js + Express) | The only entry point to the data. Inside it: | US1–US7 |
| · Access control | Runs first on every request: session cookie after sign-in; a rule per resource says which role may use it, and only for its own AMAP or farm (NFR-04, NFR-22). Then the route handles the request cookie after sign-in; a rule per resource says which role may use it, and only for its own AMAP or farm (NFR-04, NFR-22) | T6 |
| · Routes | Map REST resources and HTTP verbs to the domain services; answer JSON with HTTP status codes | |
| · Domain services | The business rules, one service per area of the domain model (section 5), with the same names | US1–US7 |
| · Repositories | Read and write the domain objects in PostgreSQL through Prisma | |
| · Email sender | Sends the emails by SMTP; without SMTP settings it only writes them to the log (development and tests) | US2 |
| · Payment gateway | Creates and checks Stripe Checkout sessions; payments are off without a Stripe test key | US4 |
| **PostgreSQL** | Stores all the platform's data, photos included, for every AMAP (NFR-22) | US1–US7 |
| **Cloudflare Tunnel** (external) | Publishes the server at https://fairamap.b-host.me with HTTPS (NFR-05) without opening ports on the home router | — |
| **Resend** (external) | Delivers the emails sent to the producers when a subscription period opens | US2 |
| **Stripe** (external, test mode) | Payment provider: hosts the Checkout page where the co-producer pays (card, MB WAY, Multibanco) | US4 |

**How a request flows.** The browser calls the public address over HTTPS; Cloudflare forwards it through the tunnel to
nginx, which serves the web app or passes `/api` calls to the REST API. There, access control checks the session and
the role, the domain service applies the rules and the repository reads or writes PostgreSQL. To pay (US4), the API
creates a Checkout session in Stripe and the browser is redirected to Stripe's page; when it comes back, the API asks
Stripe whether the payment was made before recording it. The platform never sees card data.

**Hosting.** The MVP is online at **https://fairamap.b-host.me**. It runs on a group member's home PC used as a
server, where Docker Compose runs three containers: PostgreSQL, the REST API and the web server (nginx). Cloudflare
Tunnel gives it the public address with HTTPS (NFR-05) without opening any port on the home router. Every push to
`main` runs the automated tests and the build on GitHub Actions; every two minutes the server checks for a new commit
on `main` and publishes it only if those checks passed, so a commit with failing tests never reaches the site. The
version online can be checked at https://fairamap.b-host.me/api/health. Branches of each user story only run the
checks: nothing is published until it is merged into `main` (decision D9). The cost is zero (own hardware and free
plans; see section 4.2).

**Design choices.**

- **One REST API for every screen.** The web app only calls the API, so another client (for example a phone app)
  could use the same rules.
- **Ports for the external systems.** The domain services use an *Email sender* and a *Payment gateway*, not Resend
  or Stripe directly. The tests replace them with fakes; another email service only needs other SMTP settings, and
  another payment provider needs only a new gateway.
- **Several AMAPs on one platform** (NFR-22): every AMAP's data is in the same database, and access control lets each
  manager, producer and co-producer reach only their own AMAP or farm.

**Limits at the end of Sprint 1.** Everything runs on one machine (a member's home PC) with no redundancy, and database
backups are manual; a managed host is in the backlog. The account statements of US5 are calculated on request and not
stored yet. Notifications are email only: push notifications (optional in NFR-15) and stored notification records
(SRS NOTIFICATION entity) are not built.

## 4.2 Technologies Used

The brief asks for freely accessible (free-of-charge) technologies, languages and platforms. Every choice below is free
for this project; the reasons are in [TechStackEN.md](../TechStackEN.md) (decision D5, 02/12).

| Technology | Used for | Why it was chosen | Free |
|---|---|---|---|
| TypeScript | Language of the web app and the REST API | One language for all the code, so every member can read it; types model domain values (Money, Quantity, dates) instead of plain text | Yes (Apache 2.0) |
| React + Vite | Web app | Most used UI library, well documented; Vite gives a fast development server and build | Yes (MIT) |
| Node.js + Express | REST API | Small, simple framework for a REST API | Yes (MIT) |
| PostgreSQL | Database | Relational database: the domain model is mostly associations (offers, subscriptions, payments) | Yes (PostgreSQL licence) |
| Prisma | Data access and database migrations | Schema file close to the domain model; versioned migrations | Yes (Apache 2.0) |
| Vitest + Supertest | Automated tests | One test (or more) per acceptance criterion, calling the REST API as a client would | Yes (MIT) |
| nginx | Web server | Serves the built web app and forwards `/api` to the REST API | Yes (BSD-2) |
| Docker / Docker Compose | Local database; running the whole platform on the server | Same PostgreSQL for every member with one command; the server runs database, API and web server together | Yes (Docker Desktop free for education; Docker Engine Apache 2.0) |
| nodemailer + Resend | Email to the producers (US2, NFR-15) | Plain SMTP keeps the provider replaceable; Resend's free plan (100 emails a day) is far above one AMAP's needs | Yes (nodemailer MIT-0; Resend free plan) |
| Stripe Checkout, test mode | Payments (US4) | The client accepted a payment provider (interview 10/11); Stripe's hosted page keeps card data out of the platform; MB WAY and Multibanco are what Portuguese co-producers use | Yes in test mode (real payments would have a fee per transaction: a client decision, not part of the MVP) |
| Cloudflare Tunnel | Public HTTPS address of the server | HTTPS (NFR-05) without opening ports at home | Yes (free plan) |
| GitHub + GitHub Actions | Code repository; tests and build on every push; automatic deploy when the checks pass on `main` | Shared code, branches and history for the group | Yes (free plan) |

**How the API follows REST.**

- **Resources, not actions.** URLs name things of the domain model, nested where one belongs to another:
  `/producers/{id}/products`, `/amaps/{id}/subscription-periods`, `/subscription-periods/{id}/delivery-dates`,
  `/subscriptions/{id}/payments`. An action that changes a state is also a resource: opening a period is
  `POST /subscription-periods/{id}/opening`, signing in is `POST /sessions`.
- **HTTP verbs with their meaning.** `GET` reads, `POST` creates, `PUT` replaces, `PATCH` changes part of a resource and
  `DELETE` removes it; a `GET` never changes data.
- **Status codes.** `200` OK, `201` Created (with a `Location` header), `204` No Content; `400` malformed request,
  `401` not signed in, `403` not allowed (wrong role or another AMAP), `404` not found, `409` conflict with the current
  state (for example a period already open, or subscriptions closed), `422` invalid data (for example a delivery date
  outside the period), `503` an external service is not available, `500` an unexpected error.
- **JSON** in both directions; errors share one format, `{ "error": { "code", "message" } }`, so the web app shows each
  error in Portuguese or English from its code.
- **Each request stands on its own:** it carries the session cookie, which identifies the signed-in person; the API
  keeps no screen state between requests.
