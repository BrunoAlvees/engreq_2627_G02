# 10 Elicitation process and methodology

**Owner:** Leonor Marinho · **Updated on:** 12/11/2026 · **Status:** updated with E-8, for review
**Sources:** assignment ([engreq_tp1_2026_27_v2_EN.pdf](../../../briefs/engreq_tp1_2026_27_v2_EN.pdf)), [interviews/](../../elicitation/interviews/), [techniques/](../../elicitation/techniques/README.md), [requirements/README.md](../../requirements/README.md), [SRS work split](../SRSWorkSplitEN.md), git history

## Approach

The assignment asks for the elicitation methodology presented in the course, with all techniques valid and combinable. The group worked in **five steps**, repeated as new information arrived (iterative approach):

| Step | What the group did | Output |
|---|---|---|
| 1. Understand the context | Read the assignment and the first session with the client; identify the domain (AMAP/CSA) and what FAIR wants | [Known information on the project](../../elicitation/interviews/23-09-2026/LevantamentoInfo23_09_v2EN.md) |
| 2. Prepare | Study existing sources before meeting stakeholders: documents, competitors, market, differentiation. Write open questions first and specific ones afterwards (lecturer's advice) | [Techniques 1 to 4](../../elicitation/techniques/README.md), question lists |
| 3. Elicit | Sessions with stakeholders (client, producer, co-producer) and notes from classes; group brainstorms | [Session notes and supplements](../../elicitation/interviews/) |
| 4. Analyse and specify | Consolidate what was heard into candidate requirements with a **source** for each one; give priority (MoSCoW); mark what is not validated; reduce and group requirements | [Requirements by feature](../../requirements/README.md) |
| 5. Validate | Take the requirements marked "To validate" and the open questions (DV, PA) to the next sessions; update the documents with the answers | [Question guide for the session of 10/11](../../elicitation/interviews/10-11-2026/PerguntasEntrevista10_11PT.md) |

## Principles followed

- **Open questions first, specific ones later.** The first sessions asked about how the AMAP works day to day, the people involved, the documents and what goes wrong. Technical questions came after, with the right stakeholder (advice of 23/09).
- **Documents say what people do not say.** The group asked for and analysed real documents (order form, terms and conditions, guide for new co-producers, charter of principles), and compared them with the interviews to find differences and gaps ([results of technique 2](../../elicitation/techniques/ResultadosAnaliseDocumentalEN.md)).
- **Each requirement has a source.** Interviews are coded E-1 to E-8, documents D-A to D-F, techniques CA, DOC and N. This lets the group justify each requirement and trace it back.
- **Nothing is "validated" without the stakeholder.** Information from one stakeholder is treated as one point of view. Uncertain points stay as "To validate" or as open questions.
- **Each AMAP has its own rules** and **an AMAP is made of people** (guiding principles of the 14/10 brainstorm): the system is configurable and does not replace the personal relationship.
- **Everything is recorded in the repository** (planning, sessions, tasks, artefacts), as the assignment requires, in **Portuguese and English**.

## Timeline

| Date | Activity | Type | Evidence |
|---|---|---|---|
| 23/09 | First session: FAIR presented by the lecturer as client | Interview (E-1) | [Notes](../../elicitation/interviews/23-09-2026/LevantamentoInfo23_09_v2EN.md) |
| 29/09 | Session with Sofia Araújo (BioGoods, producer) | Interview (E-2) | [Notes](../../elicitation/interviews/29-09-2026/LevantamentoInfo29_09EN.md), [supplement](../../elicitation/interviews/29-09-2026/Complemento29_09EN.md) |
| 06/10 | Session with Luisa Marques (co-producer, AMAP UPTEC Baixa) and analysis of the order form | Interview (E-3), document analysis | [Notes](../../elicitation/interviews/06-10-2026/LevantamentoInfo06_10EN.md), [supplement](../../elicitation/interviews/06-10-2026/Complemento06_10EN.md) |
| 06/10–14/10 | Techniques 1 to 4 (competitors, document analysis, market, differentiation) | Pre-elicitation | [techniques/](../../elicitation/techniques/README.md) |
| 07/10 | Class: how new co-producers join (E-4) | Observation | [Requirements README](../../requirements/README.md) |
| 14/10 | Group brainstorm: guiding principles | Brainstorm | [Requirements README](../../requirements/README.md) |
| week of 12/10 | Class: lecturer on the business model (E-5, overheard, not recorded); confirmed directly in E-8 | Observation | [Requirements README](../../requirements/README.md) |
| 21/10 | Consolidated first list of requirements; decision on centralised collection | Analysis, brainstorm | [requirements/](../../requirements/README.md) |
| week of 19/10 | Class: invoicing is out of scope (E-6) | Interview (client) | [Requirements README](../../requirements/README.md) |
| 28/10 | Class: how a producer joins an AMAP (E-7); requirements reduced (lecturer's advice) | Interview (client), analysis | [requirements/](../../requirements/README.md) |
| 30/10 | Identifiers changed to `FR-nn` / `NFR-nn` | Analysis | [Requirements README](../../requirements/README.md) |
| 10/11 | PL class: interview with the lecturer as **FAIR representative** and as **AMAP management** (30 min); the producer was not interviewed | Interview (E-8) | [Notes](../../elicitation/interviews/10-11-2026/Entrevista10_11EN.md), [questions](../../elicitation/interviews/10-11-2026/PerguntasEntrevista10_11PT.md) |

## Roles in the process

Each business analyst owns one or more techniques or sections (see [10.2](10.2_AppliedTechniquesEN.md) and the [SRS work split](../SRSWorkSplitEN.md)). During sessions the group used three roles: **who asks**, **who takes notes** and **who keeps time** (see the question guide for the session of 10/11). Decisions on scope and priorities are taken **together** in group meetings and recorded in the repository.

## How requirements were treated

1. **Collect** statements, documents and observations, with date and source.
2. **Separate** what was said by the stakeholder from what the group concluded. Doubts become a list of questions (DV, PA).
3. **Write** each requirement as "The system shall…", one verifiable statement per row, with actor, priority, source and status.
4. **Prioritise** with MoSCoW. The priorities are a proposal until the client confirms.
5. **Review and reduce:** requirements that measured the same thing were grouped (103 to 42 functional and 32 to 22 non-functional on 28/10, following the lecturer's advice to reduce detail; new requirements added afterwards bring the current total to 45 FR and 24 NFR).
6. **Validate** in the next session and mark the status "Validated" only with a source. The session of 10/11 (E-8) validated, among others, centralised collection, the pricing model, producer joining and collection confirmation.

## Open points

- The **producer** was not interviewed in E-8. The questions on notice for planning, shortages and when each product is charged remain open (see §4 of the [E-8 notes](../../elicitation/interviews/10-11-2026/Entrevista10_11EN.md)); the requirements that depend on them keep their status.
- E-4 (07/10) was not recorded and was not said to the group as the client: E-8 confirmed the waiting list, but not the trial deliveries. E-5 (centralised collection) was confirmed directly in E-8.
- Dates of E-5 and E-6 are given by week because the repository does not record the exact day.
