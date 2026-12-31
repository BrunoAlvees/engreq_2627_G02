# AGENTS.md — rules for every AI agent in this repository

Read by Codex and (through `CLAUDE.md` / `GEMINI.md`) by Claude Code and Gemini CLI.
Human guide: [docs/bmad/BMADGuideEN.md](docs/bmad/BMADGuideEN.md) · [docs/bmad/GuiaBMADPT.md](docs/bmad/GuiaBMADPT.md).

## Project

FAIR-AMAP, ENGREQ (ISEP 2026/27), Group 02. A web platform that supports the regular
activity of AMAPs/CSAs. Pilot: AMAP Porto. TP2 = build an MVP in two Scrum sprints
(Sprint 1: 23/11 → 13/12, Sprint 2: 14/12 → 10/01). Brief: `docs/briefs/engreq_tp2_2026_27.pdf`.

**Sprint 2: read [docs/tp2/Sprint2TeamGuideEN.md](docs/tp2/Sprint2TeamGuideEN.md) first** (owners, deadlines, how the stories connect).

## The plan is the group's, not yours

1. **Never invent requirements.** The sources of truth, in this order:
   1. `docs/briefs/engreq_tp2_2026_27.pdf` (version 2.1: the 10 user stories);
   2. the group's domain model, story map and backlog in `docs/` and `_bmad-output/planning-artifacts/`;
   3. the TP1 SRS in `docs/tp1/srs/` (non-functional requirements, glossary);
   4. professor feedback: `docs/tp2/recommendations/RecomendacoesDefesaTP1PT.md`.
   If something is missing or ambiguous, **stop and ask** — the group asks the client, not the AI.
2. **Domain model first.** Code entities follow the domain model and the glossary (same names).
   No `string` where a domain type belongs (Quantity + Unit, Money, DateRange, enums).
3. **One story at a time.** Implement only the story you were given, within its acceptance criteria.

## Definition of done (every story)

- Every acceptance criterion has at least one automated test, and all tests pass.
- REST API design (resources, HTTP verbs, status codes).
- Only freely accessible (free-of-charge) technologies, languages and platforms: the brief
  asks for "tecnologias/linguagens/plataformas de livre acesso". Justify each choice.
- Story file updated (status, files changed) in `_bmad-output/implementation-artifacts/`.

## User interface

- Build screens with the base components in `app/frontend/src/ui/` (see its README and the `/ui` page).
  No new colours, fonts or button styles.
- **Look** from the TP1 mockups in `docs/tp1/srs/mockups/` (the README there and in `src/ui` say which
  mockup goes with each US). **Content** (fields, classes, actions) from the TP2 domain model and the
  story's acceptance criteria. The mockups predate the professor's corrections: when they disagree,
  the domain model wins; do not add fields or features only because a mockup shows them.
- Interface text in **Portuguese and English** (TP1 NFR-13): Portuguese by default (the client is
  Portuguese), English because a group member (Jakub) does not speak Portuguese. Every screen keeps its
  texts in both languages and follows the PT/EN switch. Code, comments and TP2 docs stay
  in English.

## AI-use log (required by the TP2 report)

The report must list where AI was used and the prompts. After each BMAD workflow or relevant
prompt, append one line to `docs/tp2/ai-usage-log.md`: date, member, tool, workflow/prompt, what
was produced, what the group changed.

## Branches

- `main`: the published version. Every push to `main` with passing tests goes live on the server, so never commit to it
  directly; `develop` is merged into it only when the group agrees.
- `develop`: the group's shared branch, with the work of everyone. Start here, not from `main`.
- `<story>-review` (e.g. `us10-review`): one branch per story, created from an up-to-date `develop` and merged back into
  it after another member's review.
- Before changing files, check the current branch. On `main` or `develop`, propose a story branch first.

## Repository conventions

- TP2 documents (report sections, plans, BMAD artifacts): Markdown, **English only**
  (suffix `EN`). TP1 documents keep their existing PT and EN versions.
- Do not edit or delete other members' files without being asked.
- Never `git push` or commit unless the member explicitly asks.
