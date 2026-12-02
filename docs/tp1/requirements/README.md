# Requisitos / Requirements

**Atualizado em / Updated on:** 11/11/2026

**PT:** Lista consolidada dos requisitos da FAIR-AMAP, organizada por **funcionalidade do sistema** (as "System features" do template do SRS). Junta os requisitos candidatos das sessões com stakeholders e das quatro técnicas de elicitação. Cada requisito indica a sua **fonte**, para se poder justificar na defesa. Parte dos requisitos foi validada pelo cliente na sessão de 10/11 (E-8), a última antes da entrega do SRS. Os restantes têm fonte, mas as prioridades e as regras são proposta do grupo (ver secções 2.5 e 10.4 do SRS).

**EN:** Consolidated list of FAIR-AMAP requirements, organised by **system feature** (the "System features" of the SRS template). It brings together the candidate requirements from the stakeholder sessions and the four elicitation techniques. Each requirement states its **source** so it can be justified in the presentation. Some requirements were validated by the client in the session of 10/11 (E-8), the last one before the SRS was delivered. The others have a source, but their priorities and rules are a group proposal (see SRS sections 2.5 and 10.4).

## Princípios orientadores / Guiding principles
Definidos no brainstorm de 14/10 / Defined in the 14/10 brainstorm.

1. **PT:** **Cada AMAP tem as suas regras.** O sistema é configurável por AMAP e por produtor e não impõe um modelo único. **EN:** **Each AMAP has its own rules.** The system is configurable per AMAP and per producer and does not impose a single model.
2. **PT:** **Uma AMAP é feita de pessoas.** A prioridade é o contacto direto entre produtores e coprodutores. A aplicação **simplifica e automatiza** o processo, mas não substitui essa relação: os contactos ficam sempre visíveis. **EN:** **An AMAP is made of people.** The priority is direct contact between producers and co-producers. The app **simplifies and automates** the process but does not replace that relationship: contact details are always visible.
3. **PT:** **As entregas de uma AMAP não são semanais.** Quem quer receber todas as semanas subscreve duas AMAP (FR-07). **EN:** **AMAP deliveries are not weekly.** Those who want deliveries every week subscribe to two AMAPs (FR-07).

## Ficheiros / Files

| # | Funcionalidade / Feature | Prefixo / Prefix | Ficheiros / Files |
|---|---|---|---|
| RF01 | Gestão da AMAP e dos membros / AMAP and member management | `RF-MEM` | [PT](RF01_GestaoAMAPMembrosPT.md) · [EN](RF01_GestaoAMAPMembrosEN.md) |
| RF02 | Catálogo e ofertas / Catalogue and offers | `RF-CAT` | [PT](RF02_CatalogoOfertasPT.md) · [EN](RF02_CatalogoOfertasEN.md) |
| RF03 | Ciclos e subscrições / Cycles and subscriptions | `RF-SUB` | [PT](RF03_CiclosSubscricoesPT.md) · [EN](RF03_CiclosSubscricoesEN.md) |
| RF04 | Calendário e entregas / Calendar and deliveries | `RF-ENT` | [PT](RF04_CalendarioEntregasPT.md) · [EN](RF04_CalendarioEntregasEN.md) |
| RF05 | Pagamentos e faturação / Payments and invoicing | `RF-PAG` | [PT](RF05_PagamentosFaturacaoPT.md) · [EN](RF05_PagamentosFaturacaoEN.md) |
| RF06 | Comunicação e notificações / Communication and notifications | `RF-COM` | [PT](RF06_ComunicacaoPT.md) · [EN](RF06_ComunicacaoEN.md) |
| RF07 | Comunidade e organização / Community and organisation | `RF-CMD` | [PT](RF07_ComunidadePT.md) · [EN](RF07_ComunidadeEN.md) |
| RF08 | Relatórios e indicadores / Reports and indicators | `RF-REL` | [PT](RF08_RelatoriosIndicadoresPT.md) · [EN](RF08_RelatoriosIndicadoresEN.md) |
| RNF | Atributos de qualidade, interfaces e restrições / Quality attributes, interfaces and constraints | `RNF-*` | [PT](RNF_AtributosQualidadePT.md) · [EN](RNF_AtributosQualidadeEN.md) |
| — | Diagramas / Diagrams | — | [diagrams/](diagrams/README.md) |
| — | Perguntas em aberto / Open questions | `PA-nn` | [PT](PerguntasEmAbertoPT.md) · [EN](PerguntasEmAbertoEN.md) |

## Convenções / Conventions

### Identificadores / Identifiers
- **PT:** `FR-<nn>` para requisitos funcionais (FR-01 a FR-45, numerados de seguida pela ordem das funcionalidades) e `NFR-<nn>` para não funcionais (NFR-01 a NFR-24). As **funcionalidades** identificam-se pela secção do SRS (3.1 a 3.8); os ficheiros `RF01`…`RF08` são só ficheiros de trabalho. **Um ID nunca é reutilizado** depois de publicado: se um requisito for rejeitado, fica na tabela com o estado "Rejeitado". **Exceções:** na revisão de 28/10 os requisitos foram agrupados e renumerados (cada ficheiro tem uma tabela de correspondência); a 30/10 passaram do formato `RF-<ÁREA>-<nn>` / `RNF-<TIPO>-<nn>` para `FR-<nn>` / `NFR-<nn>`, porque o relatório é em inglês (tabela abaixo).
- **EN:** `FR-<nn>` for functional requirements (FR-01 to FR-45, numbered in sequence following the order of the features) and `NFR-<nn>` for non-functional ones (NFR-01 to NFR-24). **Features** are identified by their SRS section (3.1 to 3.8); the `RF01`…`RF08` files are only working files. **An ID is never reused** once published: if a requirement is rejected, it stays in the table with status "Rejected". **Exceptions:** in the 28/10 review requirements were grouped and renumbered (each file has a mapping table); on 30/10 they moved from the `RF-<AREA>-<nn>` / `RNF-<TYPE>-<nn>` format to `FR-<nn>` / `NFR-<nn>`, because the report is in English (table below).

#### Correspondência de IDs (30/10) / ID mapping (30/10)
| Novo / New | Anterior / Previous | Novo / New | Anterior / Previous |
|---|---|---|---|
| FR-01 | RF-MEM-01 | NFR-01 | RNF-USA-01 |
| FR-02 | RF-MEM-02 | NFR-02 | RNF-USA-02 |
| FR-03 | RF-MEM-03 | NFR-03 | RNF-USA-03 |
| FR-04 | RF-MEM-04 | NFR-04 | RNF-SEG-01 |
| FR-05 | RF-MEM-05 | NFR-05 | RNF-SEG-02 |
| FR-06 | RF-MEM-06 | NFR-06 | RNF-SEG-03 |
| FR-07 | RF-MEM-07 | NFR-07 | RNF-SEG-04 |
| FR-08 | RF-MEM-08 | NFR-08 | RNF-SEG-05 |
| FR-09 | RF-MEM-09 | NFR-09 | RNF-DES-01 |
| FR-10 | RF-MEM-10 | NFR-10 | RNF-DES-02 |
| FR-11 | RF-CAT-01 | NFR-11 | RNF-DIS-01 |
| FR-12 | RF-CAT-02 | NFR-12 | RNF-DIS-02 |
| FR-13 | RF-CAT-03 | NFR-13 | RNF-I18N-01 |
| FR-14 | RF-CAT-04 | NFR-14 | RNF-I18N-02 |
| FR-15 | RF-CAT-05 | NFR-15 | RNF-INT-01 |
| FR-16 | RF-CAT-06 | NFR-16 | RNF-INT-02 |
| FR-17 | RF-SUB-01 | NFR-17 | RNF-INT-03 |
| FR-18 | RF-SUB-02 | NFR-18 | RNF-RES-01 |
| FR-19 | RF-SUB-03 | NFR-19 | RNF-RES-02 |
| FR-20 | RF-SUB-04 | NFR-20 | RNF-RES-03 |
| FR-21 | RF-SUB-05 | NFR-21 | RNF-RES-04 |
| FR-22 | RF-SUB-06 | NFR-22 | RNF-RES-05 |
| FR-23 | RF-SUB-07 | NFR-23 | RNF-RES-06 |
| FR-24 | RF-ENT-01 | NFR-24 | RNF-RES-07 |
| FR-25 | RF-ENT-02 | | |
| FR-26 | RF-ENT-03 | | |
| FR-27 | RF-ENT-04 | | |
| FR-28 | RF-ENT-05 | | |
| FR-29 | RF-ENT-06 | | |
| FR-30 | RF-PAG-01 | | |
| FR-31 | RF-PAG-02 | | |
| FR-32 | RF-PAG-03 | | |
| FR-33 | RF-PAG-04 | | |
| FR-34 | RF-PAG-05 | | |
| FR-35 | RF-COM-01 | | |
| FR-36 | RF-COM-02 | | |
| FR-37 | RF-COM-03 | | |
| FR-38 | RF-COM-04 | | |
| FR-39 | RF-CMD-01 | | |
| FR-40 | RF-CMD-02 | | |
| FR-41 | RF-CMD-03 | | |
| FR-42 | RF-REL-01 | | |
| FR-43 | RF-REL-02 | | |
| FR-44 | RF-REL-03 | | |

### Formato / Format
- **PT:** "O sistema deve…" (um requisito por linha, verificável). Colunas: **ID · Requisito · Ator · Prioridade · Fonte · Estado**. Os **requisitos não funcionais** (NFR) também usam "deve", mas a frase pode começar pelo atributo (ex.: "Todas as comunicações devem ser cifradas"). As tabelas de NFR não têm a coluna Ator: **ID · Requisito · Prioridade · Fonte · Estado** (na tabela de restrições, a coluna chama-se **Restrição**).
- **EN:** "The system shall…" (one verifiable requirement per row). Columns: **ID · Requirement · Actor · Priority · Source · Status**. **Non-functional requirements** (NFR) also use "shall", but the sentence may start with the attribute (e.g. "All communications shall be encrypted"). NFR tables have no Actor column: **ID · Requirement · Priority · Source · Status** (in the constraints table, the column is called **Constraint**).

### Prioridade (MoSCoW) / Priority (MoSCoW)
| | PT | EN |
|---|---|---|
| **M** | Must: obrigatório na 1.ª versão | Must: required in the first version |
| **S** | Should: importante, mas a solução funciona sem ele | Should: important, but the solution works without it |
| **C** | Could: desejável, se houver tempo | Could: desirable if time allows |
| **W** | Won't (desta vez): fora do âmbito desta versão | Won't (this time): out of scope for this version |

### Estado / Status
| PT | EN | Significado / Meaning |
|---|---|---|
| Proposto | Proposed | Tem fonte, mas não foi validado com o cliente; inclui as decisões do grupo sobre perguntas que já não foi possível fazer / Has a source but was not validated with the client; includes group decisions on questions that could no longer be asked |
| A validar | To validate | Depende de uma dúvida em aberto (ver coluna Fonte) / Depends on an open question (see Source column) |
| Ideia | Idea | Proposta do grupo a avaliar na implementação / Group proposal to assess during implementation |
| Validado | Validated | Confirmado pelo cliente ou stakeholder, com a fonte / Confirmed by the client or stakeholder, with the source |
| Validado em parte | Partly validated | Parte do requisito foi confirmada; o estado indica o que continua em aberto / Part of the requirement was confirmed; the status states what is still open |
| Rejeitado | Rejected | Fora do âmbito ou descartado / Out of scope or discarded |

### Fontes / Sources
| Código / Code | Fonte / Source |
|---|---|
| E-1 | Sessão de 23/09 (professor como cliente FAIR) — [resumo](../elicitation/interviews/23-09-2026/LevantamentoInfo23_09_v2PT.md) |
| E-2 | Sessão de 29/09 (BioGoods, produtora) — [resumo](../elicitation/interviews/29-09-2026/LevantamentoInfo29_09PT.md), [complemento](../elicitation/interviews/29-09-2026/Complemento29_09PT.md) |
| E-3 | Sessão de 06/10 (coprodutora da AMAP UPTEC Baixa) — [resumo](../elicitation/interviews/06-10-2026/LevantamentoInfo06_10PT.md), [complemento](../elicitation/interviews/06-10-2026/Complemento06_10PT.md) |
| E-4 | Aula de 07/10 (professor, processo de adesão; a lista de espera foi confirmada na E-8, as entregas experimentais não) / Class of 07/10 (lecturer, joining process; the waiting list was confirmed in E-8, trial deliveries were not) |
| E-5 | Aula da semana de 12/10 (professor, em conversa com outro grupo sobre o modelo de negócio; fonte indireta, ouvida pelo Bruno): o dinheiro das subscrições é recolhido num só ponto e distribuído pelos produtores, com um resumo de quem pagou e quanto. **Confirmado diretamente na E-8.** / Class in the week of 12/10 (lecturer, talking to another group about the business model; indirect source, overheard by Bruno): subscription money is collected in one place and distributed among producers, with a summary of who paid and how much. **Confirmed directly in E-8.** |
| E-6 | Aula da semana de 19/10 (professor como cliente FAIR, em resposta a uma pergunta do Bruno sobre como os produtores passam as faturas): a faturação está fora do âmbito / Class in the week of 19/10 (lecturer as FAIR client, answering Bruno's question on how producers issue invoices): invoicing is out of scope |
| E-7 | Aula de 28/10 (professor como cliente FAIR): um produtor candidata-se a uma AMAP; membros da AMAP podem ir ao local de produção verificar como se produz (opcional); depois o produtor indica as disponibilidades de entrega e o que pode entregar / Class of 28/10 (lecturer as FAIR client): a producer applies to an AMAP; AMAP members may visit the farm to check how they produce (optional); then the producer states their delivery availability and what they can deliver |
| E-8 | Entrevista de 10/11 nas aulas PL (professor como representante da FAIR e como gestão de uma AMAP) — [notas](../elicitation/interviews/10-11-2026/Entrevista10_11PT.md) / Interview of 10/11 in the PL classes (lecturer as FAIR representative and as AMAP management) — [notes](../elicitation/interviews/10-11-2026/Entrevista10_11EN.md) |
| D-A … D-F | Documentos da AMAP Porto e da rede — [análise](../elicitation/doc_AMAP/AnaliseDocumentosAMAPPT.md), [resultados](../elicitation/techniques/ResultadosAnaliseDocumentalPT.md) |
| DOC-nn | Requisitos candidatos da análise documental (técnica 2) |
| N01 … N19 | Necessidades da [análise de diferenciação](../elicitation/techniques/AnaliseDiferenciacaoPT.md) (técnica 4) |
| CA | [Análise de concorrência](../elicitation/techniques/CompetitorAnalysis.md) (técnica 1) |
| C1 … C9, DV-nn | Diferenças entre fontes e dúvidas sobre os processos atuais — [resultados §4.2](../elicitation/techniques/ResultadosAnaliseDocumentalPT.md), [dúvidas](../elicitation/techniques/DuvidasProcessosAtuaisPT.md) / Differences between sources and doubts about current processes |
| PA-nn | [Perguntas em aberto](PerguntasEmAbertoPT.md) / [Open questions](PerguntasEmAbertoEN.md) |
| Hip. | Hipótese do grupo, sem fonte de stakeholder / Group hypothesis, no stakeholder source |
| Brainstorm dd/mm | Ideia surgida num brainstorm do grupo (ver nota no ficheiro da área) / Idea from a group brainstorm (see note in the area file) |
| Proposta do grupo dd/mm | Decisão tomada pelo grupo (ex.: cobrança centralizada a 21/10) / Decision taken by the group (e.g. centralised collection on 21/10) |
| RGPD / GDPR, PSD2 | Legislação aplicável / Applicable legislation |

## Atores / Actors
| PT | EN | Descrição / Description |
|---|---|---|
| Coprodutor | Co-producer | Consumidor que subscreve produtos da AMAP / Consumer who subscribes to AMAP products |
| Produtor | Producer | Agricultor ou transformador que oferece produtos / Farmer or processor who offers products |
| Gestão da AMAP | AMAP management | Pessoa, comissão ou grupos de trabalho que organizam a AMAP / Person, committee or working groups that run the AMAP |
| Interessado (futuro coprodutor) | Prospective co-producer | Pessoa que quer aderir a uma AMAP como coprodutor; um produtor que quer entrar numa AMAP candidata-se como Produtor (FR-08) / Person who wants to join an AMAP as a co-producer; a producer who wants to join an AMAP applies as a Producer (FR-08) |
| Administrador FAIR | FAIR administrator | Gere a plataforma e as AMAP clientes / Manages the platform and client AMAPs |
| Sistema | System | Ações automáticas (notificações, cálculos) / Automatic actions (notifications, calculations) |

## Decisões de âmbito / Scope decisions
- **C6 – Intermediação / Intermediation (resolvida na E-8 / resolved in E-8):** **PT:** a Carta de Princípios das AMAP exclui intermediários, e as regras de faturação (software certificado pela AT) e de pagamentos (PSD2) impedem o sistema de guardar dinheiro ou emitir faturas. A 21/10, a partir da E-5, o grupo propôs a **cobrança centralizada através de um prestador de pagamentos licenciado**, sem o sistema guardar o dinheiro nem emitir faturas (NFR-17, NFR-19, FR-32). **A FAIR aceitou esta proposta na E-8**; as taxas do meio de pagamento são um custo do produtor ou são descontadas de forma transparente. A compatibilidade com a Carta de Princípios não foi discutida e fica como decisão do grupo. **EN:** the AMAP Charter of Principles excludes intermediaries, and invoicing rules (AT-certified software) and payment rules (PSD2) prevent the system from holding money or issuing invoices. On 21/10, based on E-5, the group proposed **centralised collection through a licensed payment provider**, without the system holding the money or issuing invoices (NFR-17, NFR-19, FR-32). **FAIR accepted this proposal in E-8**; payment method fees are a producer cost or are deducted transparently. Compatibility with the Charter of Principles was not discussed and remains a group decision.
- **Modelo de cobrança da FAIR / FAIR pricing model (resolvido na E-8 / resolved in E-8):** **PT:** fee mínima **por AMAP** mais uma percentagem das transações, com uma experiência piloto quase gratuita em Portugal (FR-34, NFR-21). **EN:** a minimum fee **per AMAP** plus a percentage of the transactions, with an almost free pilot in Portugal (FR-34, NFR-21).
- **N19 – Automatização vs. relação pessoal / Automation vs. personal relationship (decisão do grupo / group decision):** **PT:** os stakeholders valorizam a relação pessoal entre produtores e coprodutores (E-3, D-D). A automatização da composição do cabaz (FR-25) e da confirmação de levantamento (FR-28) **foi pedida** pelos stakeholders (E-2, E-3, E-8) e não está em causa. Ficou por validar, e é tratado como decisão do grupo: (1) se as exclusões e preferências, hoje tratadas de forma informal porque a produtora conhece cada coprodutor (E-3), devem passar a ser registadas no sistema (FR-19) ou continuar a ser combinadas diretamente; (2) como evitar que a AMAP fique mais impessoal, já que os sacos com nome tornaram a distribuição viável mas "desumanizaram um bocadinho" a AMAP (E-3), e o FR-29 gera as etiquetas desses sacos; (3) se preferem manter o WhatsApp para a comunicação informal e usar o sistema só para a gestão. **EN:** stakeholders value the personal relationship between producers and co-producers (E-3, D-D). Automating the basket contents (FR-25) and collection confirmation (FR-28) **was requested** by the stakeholders (E-2, E-3, E-8) and is not in question. Not validated, and handled as a group decision: (1) whether exclusions and preferences, currently handled informally because the producer knows each co-producer (E-3), should be recorded in the system (FR-19) or keep being agreed directly; (2) how to avoid making the AMAP more impersonal, since named bags made distribution viable but made the AMAP "a little dehumanised" (E-3), and FR-29 generates the labels for those bags; (3) whether they would rather keep WhatsApp for informal communication and use the system only for management.

## Como passar para o SRS / Moving to the SRS
| Pasta / Folder | Secção do template / Template section |
|---|---|
| `RF01`…`RF08` | 3. System features (uma feature por ficheiro: Description, Stimulus/Response, Functional requirements) |
| `diagrams/ModeloDominio*` | 4. Data requirements (logical data model) · 5. Domain model |
| `diagrams/DiagramaContexto*` | 2.1 Product perspective |
| `RNF` §Interfaces | 6. External interface requirements |
| `RNF` §Qualidade | 7. Quality attributes |
| `RNF` §i18n | 8. Internationalization and localization |
| `RNF` §Restrições | 2.4 Design and implementation constraints · 9. Other requirements |
| *(a fazer / to do)* | 11. Product backlog: user stories + horas estimadas / estimated hours |

## Como contribuir / How to contribute
- **PT:** acrescentar requisitos no fim da tabela da área certa, com o próximo número livre, e atualizar **as duas versões (PT e EN)**. Mudar a prioridade ou o estado só depois de o grupo concordar, indicando a fonte (ex.: "Validado – sessão 20/10").
- **EN:** add requirements at the end of the right area's table, with the next free number, and update **both versions (PT and EN)**. Change priority or status only after group agreement, stating the source (e.g. "Validated – session 20/10").
