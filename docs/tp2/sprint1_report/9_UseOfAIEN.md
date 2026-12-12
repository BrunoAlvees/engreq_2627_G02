# 9 Use of Artificial Intelligence (report section draft)

**Owner:** Liane (task R9) · **Status:** draft (12/12/2026).
**Sources:** [AI-usage log](../ai-usage-log.md) (77 entries, 26/11 to 12/12), [AGENTS.md](../../../AGENTS.md),
TP1 defence recommendation 8 ("using AI is recommended, but the report must say what it was used for").

The group used AI throughout Sprint 1: for code, tests, documents, diagrams and code reviews. Every use was written
down in a shared log: date, member, tool, the prompt as written, what was produced and what the group changed. The full
log is in the repository (`docs/tp2/ai-usage-log.md`). This section summarises it.

## 9.1 Tools

| Tool | Used by | What for |
|---|---|---|
| Claude Code (Anthropic), with the BMAD method | Bruno, Liane, Leonor, Jakub | Most of the work: code and tests of the user stories, story files, report drafts, diagrams, code reviews, deploy set-up |
| Claude Code as a scheduled agent on the group's server | Bruno | Unattended tasks with a written brief: the first version of US5 and the drafts of 6.4 and 7.5 |
| Claude Design | Bruno | A new mockup of the catalogue screen (US1), then built in the app |
| Codex (OpenAI) | Liane | Explaining UML component diagram notation and comparing two versions of the diagram (no edits) |
| Microsoft Copilot | João | US6: code, tests, screen, story file and report drafts |

**BMAD** (an open-source method for working with AI agents) gave the group ready-made workflows. The two used most
were the story file of each user story (acceptance criteria, steps, decisions) and `bmad-code-review`, which reviews a
branch with four independent AI reviewers and sorts the findings into patches, decisions for a person, deferred items
and rejected ones.

## 9.2 What it was used for

- **Code and tests.** Every user story was built with an AI assistant, one step at a time, from the brief, the domain
  model and the TP1 requirements. Each acceptance criterion has at least one automated test (288 tests at the end of the
  sprint).
- **Code reviews.** Six reviews with `bmad-code-review` (US1, US2 twice, US3, US4, US5) before merging into `main`.
- **Documents.** Sprint 1 plan, story files, report drafts (sections 1, 2, 4, 5, 6 and 7), decisions of the domain model.
- **Diagrams.** Domain model and component diagram in draw.io; activity diagrams.
- **Infrastructure.** Automated tests on GitHub, publication on the server, email and payment set-up.
- **Testing with personas.** AI agents with the profiles of the people interviewed in TP1 used the app and reported
  problems (findings F1 to F8). They are not real users: the findings were checked by the group.

## 9.3 Examples of prompts

Most prompts are short because the context was already in the repository: `AGENTS.md` tells every agent which sources
to use (brief, domain model, TP1 SRS, professor feedback), and each story has its own story file. The examples below are
copied from the log (some translated from Portuguese); they show the three ways the group used prompts: to question a
requirement, to build from the agreed sources, and to keep decisions with a person.

| Prompt (from the log) | Member | What followed |
|---|---|---|
| "In an interview they said a producer delivered at a place and day other than the AMAP's; do we handle this case?" | Bruno | The AI found the interviews (29/09, 06/10) and TP1 FR-24; not handled in Sprint 1, added to the backlog |
| "Does it make sense to ask for the payment method? Isn't asking in instalments, before delivery, on delivery day enough?" | Bruno | PaymentOption now says *when* the co-producer pays (decision D14) |
| "Are we solving the problem or doing things without criteria?" | Bruno | Work criterion and Sprint Review demo script (Sprint 1 plan, section 2.2) |
| "Start US2, step by step" (step 1: story file from the brief, domain model and TP1 requirements) | Liane | US2 built one step at a time, each step checked before the next |
| "Write that the app can be in English and Portuguese, because Jakub does not speak Portuguese" | Liane | Rule in `AGENTS.md`: every screen in Portuguese and English (NFR-13) |
| "Update what I did for the domain-model change": BasketLine now points to Product (decisions D4, D12 to D15) | Leonor | US1 code, database schema, tests and screen brought in line with the updated domain model; logged as not reviewed yet until another member checked it |
| "Help me with US6" following AGENTS.md, the Sprint 1 plan (Q3, Q5, demo step 9), domain model D9 and report 6.5 | João | US6 code, tests and screen; João decided the four open points of 6.5 |
| "Run bmad-code-review for US4, implement obvious patches, explain every important patch and leave decision to me about implementation" | Jakub | 8 patches applied; 12 decisions left to Jakub |
| "Implement your recommended decisions in this sprint with needed changes. Bigger decisions - choose which, move to the next sprint with proper note about it." | Jakub | 4 decisions done in Sprint 1, the larger ones written as Sprint 2 items |

## 9.4 How the group checked the output

- **Written rules for every AI agent** (`AGENTS.md`): never invent requirements (the sources are the brief, the domain
  model, the TP1 SRS and the professor's feedback; when something is missing, the group asks, not the AI), use the
  domain model's names, build one story at a time, write a test for every acceptance criterion, and never commit or
  publish unless a member asks.
- **Decisions stay with the group.** The AI proposes; a member decides. The log has a column for what the group
  changed or decided, for example the payment options, the subscription deadline or the KPIs.
- **Review by another member** (decision D9): a branch only reaches `main` after another member reviews it. The AI
  review lists the findings; a person decides each one.
- **Automated checks.** Tests and build run on every push, and nothing is published if they fail.
- **Errors the group found in AI output.** Reviews of AI-built code found real defects. For example: an earlier delivery
  date could leave the subscription deadline after the first delivery (US2), and a failed save was shown as saved (US4).
  The first versions of the component diagram had the UML interface symbols the wrong way round and a dependency that
  does not exist in the code. All were fixed before merging.

**What to improve.** Some stories were built by the AI for a member who was not their owner (US4 and US7), so their
owners reviewed them late. Some log entries say "not reviewed yet": in Sprint 2 each one should be closed when the
review happens.
