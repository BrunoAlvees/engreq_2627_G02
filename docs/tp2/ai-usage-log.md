# AI usage log / Registo de uso de IA

Required by the TP2 report (section 1: "use of AI, purpose and prompts").
One line per use. / Uma linha por utilização.

| Date | Member | Tool | Workflow / prompt | Output | What the group changed |
|---|---|---|---|---|---|
| 2026-11-26 | Bruno Alves | Claude Code | Install BMAD v6.12.4 (Claude Code, Codex, Gemini); write AGENTS.md and BMAD guide | `_bmad/`, `AGENTS.md`, `docs/BMADGuideEN.md`, `docs/GuiaBMADPT.md` | Rules reviewed by Bruno |
| 2026-12-02 | Liane | Claude Code | Reorganise `docs/` (briefs, tp1, tp2, bmad), rename Portuguese folder names to English, fix relative links and path mentions | Folder moves; links updated in AGENTS.md, README.md and docs | Structure defined by Liane; the AI moved the files and updated the links |
| 2026-12-02 | Liane | Claude Code | "Write the report introduction" (Sprint 1 report, section 1) | `docs/tp2/sprint1_report/1_IntroductionEN.md` and `1_IntroductionPT.md` | Reviewed by Liane |
| 2026-12-02 | Liane | Claude Code | "Write a document with everything still to do and to decide as a group, to assign people later" | `docs/tp2/Sprint1PlanoPT.md`, `docs/tp2/Sprint1PlanEN.md` | Reviewed by Liane; owners and dates to be filled in by the group |
| 2026-12-02 | Liane | Claude Code | "Fill in the plan with how you think the work should be divided" | Proposed owners and due dates; section 5 in `docs/tp2/Sprint1Plano(PT/EN).md` | To be discussed at Sprint Planning |
| 2026-12-02 | Liane | Claude Code | Rebalance the proposed division (component diagram, NFR section, domain model section) | `docs/tp2/Sprint1Plano(PT/EN).md` updated | Changes decided by Liane |
| 2026-12-02 | Bruno Alves | Claude Code | Discuss the Sprint 1 domain model (basket, producer, FAIR) and draw it in draw.io; then "redo the model with the professor's feedback" (product family/type, simple offer + packaging, basket with a composition per date, configurable farm roles) | `docs/tp2/DomainModelTP2EN.drawio/.png/.md`, `ModeloDominioTP2PT.md`, `.pdf`, `.docx` | Concepts decided by Bruno and validated with the professor on 02/12; the AI proposed names, drew the diagram and wrote the text |
| 2026-12-03 | Liane | Claude Code | "Add something about effort points at the end of the plan" | Section 6 (effort points) in `docs/tp2/Sprint1PlanEN.md` | Removed by Liane |
| 2026-12-03 | Bruno Alves | Claude Code | "Prepare the code project" with the proposed stack (TypeScript, Express, React + Vite, PostgreSQL + Prisma, Vitest) | `app/` (backend, frontend, docker-compose), `app/README.md`, `docs/tp2/TechStackEN.md` | Stack chosen by Bruno (proposal for D5); the AI created the skeleton and the health test |
| 2026-12-03 | Bruno Alves | Claude Code | "Close the open topics discussed in class and move on with my tasks" | Decisions D2, D5, D9 and the Sprint Planning date recorded in `docs/tp2/Sprint1PlanEN.md`; T3 and T5 marked done | Decisions taken by the group in class on 02/12 and given by Bruno; the AI only wrote them down |
| 2026-12-03 | Bruno Alves | Claude Code | "Check the domain model against section 5 of the report template"; then "link AccountStatement to CoProducer and Producer" and "use plain associations for ProductFamily/ProductType/Product" | Gap list for R5; `DomainModelTP2EN.drawio` and `.md` updated (D12, D13) | Modelling decisions taken by Bruno; the AI found the gaps and edited the diagram; PNG to re-export in draw.io |
| 2026-12-03 | Bruno Alves | Claude Code | "Payment methods: we use what the brief says" | Subscription → PeriodOffer association in `DomainModelTP2EN.drawio`; decisions D14, D15 in `DomainModelTP2EN.md` | Decision taken by Bruno (follow the brief, US3/US4) |
| 2026-12-03 | Bruno Alves | Claude Code | "We still have composite links; BasketLine should be linked to Product" | All compositions replaced by plain associations; BasketLine → Product in `DomainModelTP2EN.drawio`; D4 and D12 updated in `DomainModelTP2EN.md` | Decisions taken by Bruno |
