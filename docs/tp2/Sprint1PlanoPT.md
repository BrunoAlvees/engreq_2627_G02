# Sprint 1: decisões e tarefas

**Sprint 1:** 23/11/2026 → 13/12/2026 · **Estado do documento:** proposta para o Sprint Planning
**Fontes:** [enunciado do TP2](../briefs/engreq_tp2_2026_27.pdf), [recomendações da defesa do TP1](recommendations/RecomendacoesDefesaTP1PT.md), [RNF do SRS](../tp1/requirements/RNF_AtributosQualidadePT.md), [modelo do relatório](sprint1_report/engreq_tp2_sprint1_report_g002_draft.pdf)

As decisões e as colunas **Responsável** e **Prazo** das tarefas ficam em branco: preenchem-se em grupo no Sprint Planning.
**Estado:** Por fazer · Em curso · Feito · Bloqueado.

## 1. Decisões do grupo

Tomar primeiro: as tarefas das secções 2 e 3 dependem destas decisões.

| # | Decisão | Opções / notas | O que o grupo decidiu | Data |
|---|---|---|---|---|
| D1 | Quem é o Scrum Master no Sprint 1 | Pode mudar no Sprint 2 (enunciado, 1.2) | | |
| D2 | Divisão das 7 US pelos membros | Uma US por responsável principal; o relatório pede o responsável por US (5a) | | |
| D3 | Story map e prioridades (MVP / MVI1 / MVI2 / Backlog) | Técnica de story mapping das aulas TP6/TP7; cada prioridade tem de ser justificada | | |
| D4 | Técnica de priorização a usar com o story map | Ex.: MoSCoW, RICE (aula TP5) | | |
| D5 | Tecnologias (frontend, backend, base de dados, notificações) | Têm de ser "de livre acesso" (gratuitas) e a API tem de seguir REST; justificar cada escolha | | |
| D6 | Arquitetura (componentes da solução) | Base para o diagrama de componentes (recomendação 5 da defesa) | | |
| D7 | Que RNF do SRS entram no Sprint 1 | Ex.: NFR-22 (multi-AMAP) é objetivo do enunciado; NFR-12 (rede fraca) encaixa no exemplo do enunciado | | |
| D8 | Como tratar quem apanha os produtos no campo | Recomendação 6 da defesa: ator/stakeholder no story map ou backlog | | |
| D9 | Forma de trabalhar no código | Repositório/pasta do código, branches, revisão do código gerado por IA, uso do BMAD | | |
| D10 | Horário dos Daily Scrums fora das aulas | Nas aulas práticas o docente tem de estar presente | | |

## 2. Dúvidas a levar ao cliente

Proposta para o grupo rever: são pontos que o enunciado deixa em aberto. Antes de as levar, cortar o que o TP1 já responde e acrescentar as dúvidas de cada um. Não decidir sozinhos: perguntar ao cliente (AGENTS.md, regra 1) e registar a resposta e a data. O meio das notificações (US2) não está na lista porque o NFR-15 já o define (email e push).

| # | Dúvida | US | O que o TP1 já diz | Resposta (data) |
|---|---|---|---|---|
| Q1 | A composição de um produto composto (cabaz) é fixa no catálogo ou muda em cada data de entrega? | US1, US3 | O [RF04](../tp1/requirements/RF04_CalendarioEntregasPT.md) põe a composição do cabaz em cada entrega: sugere que muda, confirmar | |
| Q2 | Que formas de pagamento e que fracionamentos devem existir (ex.: integral, mensal, por entrega)? | US3, US4 | O [RF05](../tp1/requirements/RF05_PagamentosFaturacaoPT.md) descreve a prática atual (quota mensal, carne depois da pesagem, cogumelos a cada entrega) | |
| Q3 | O que é exatamente o saldo que transita de períodos anteriores (crédito, dívida, ambos)? | US5 | Nada encontrado | |
| Q4 | Os valores a pagar/receber usam as quantidades subscritas ou as quantidades entregues? | US5, US6 | Nada encontrado | |
| Q5 | Há limite para a alteração das quantidades entregues face ao subscrito? Quem tem de ser avisado? | US6 | O FR-26 prevê registar faltas, compensações e quantidades reais entregues; o limite não está definido | |
| Q6 | Que KPIs são obrigatórios no Sprint 1, além dos dois exemplos do enunciado? | US7 | O FR-43 (RF08) fala de indicadores sociais e ambientais, prioridade Could; os KPIs de gestão da US7 são outros | |
| Q7 | Na US7 o "Gestor" é o Gestor da AMAP ou um gestor da plataforma (FAIR)? | US7 | Nada encontrado | |

## 3. Tarefas

### 3.1 Preparação

| # | Tarefa | Depende de | Responsável | Prazo | Estado |
|---|---|---|---|---|---|
| T1 | Sprint Planning: preencher este documento e registar data, decisões e capacidade | — | | | Por fazer |
| T2 | Product backlog com todas as US: ID, título, responsável, estimativa, prioridade, dependências | D2, D3 | | | Por fazer |
| T3 | Modelo de domínio do TP2: classes do glossário com o mesmo nome, cabaz decomposto em produtos, modelo estático (recomendações 1–4) | — | | | Por fazer |
| T4 | Diagrama de componentes | D5, D6 | | | Por fazer |
| T5 | Preparar o projeto de código (estrutura, base de dados, testes automáticos) | D5, D9 | | | Por fazer |
| T6 | Autenticação e papéis (Produtor, Coprodutor, Gestor da AMAP), necessários às autorizações dos diagramas | T5 | | | Por fazer |

### 3.2 Implementação das user stories

Ordem sugerida pelas dependências: US1 e US2 → US3 → US4 → US5 e US6 → US7.
Definição de feito (AGENTS.md): cada critério de aceitação tem pelo menos um teste automático e todos os testes passam; API REST; story atualizada.

| # | User story | Depende de | Responsável | Prazo | Estado |
|---|---|---|---|---|---|
| US1 | Catálogo de produtos (simples e compostos) | T3, T5 | | | Por fazer |
| US2 | Período de subscrição, datas de entrega e notificação automática dos produtores | T3, T5 | | | Por fazer |
| US3 | Oferta do produtor: datas, produtos do catálogo, formas de pagamento e fracionamento | US1, US2, Q2 | | | Por fazer |
| US4 | Subscrição da oferta pelo coprodutor: produtos, quantidades por data, pagamento | US3 | | | Por fazer |
| US5 | Cálculo dos valores a pagar e a receber, com saldos de períodos anteriores | US4, Q3, Q4 | | | Por fazer |
| US6 | Registo da entrega com alteração das quantidades | US4, Q5 | | | Por fazer |
| US7 | Consulta de KPIs de gestão | US5, US6, Q6 | | | Por fazer |

### 3.3 Relatório

Ficheiro Word partilhado; PDF em `docs/tp2/sprint1_report/`.

| # | Secção | Depende de | Responsável | Prazo | Estado |
|---|---|---|---|---|---|
| R1 | 1 Introdução | — | Liane Duarte | | Feito (rascunho) |
| R2 | 2 Processo Scrum: papéis e eventos (planning, dailies, cliente, validações com o docente, review) | D1, T1 | | | Por fazer |
| R3 | 3 Story map, product backlog e técnica de priorização | D3, D4, T2 | | | Por fazer |
| R4 | 4 Diagrama de componentes e tabela de tecnologias | D5, T4 | | | Por fazer |
| R5 | 5 Modelo de domínio | T3 | | | Por fazer |
| R6 | 6 Diagramas de atividade (6.1 a 6.7), com autorizações e notificações | US correspondentes | | | Por fazer |
| R7 | 7 Uma secção por US: texto da US, responsável, story map, justificação da prioridade, critérios de aceitação, screenshots | D2, D3, US1–US7 | Cada responsável da US | | Por fazer |
| R8 | 8 Requisitos não funcionais e como foram resolvidos | D7, implementação | | | Por fazer |
| R9 | 9 Utilização de IA (a partir do [ai-usage-log.md](ai-usage-log.md)) | — | | | Por fazer |
| R10 | 10 Conclusão: retrospetiva, estado final de cada US, plano do Sprint 2 | Sprint Review | | | Por fazer |
| R11 | 11 Anexos: prompts completos, registos dos Daily Scrums, lista de endpoints | — | | | Por fazer |
| R12 | Apagar todas as notas "[Guidance – delete before submission]" e exportar o PDF final | R1–R11 | | | Por fazer |

### 3.4 Ao longo do sprint

| # | Tarefa | Responsável | Estado |
|---|---|---|---|
| C1 | Registar cada Daily Scrum (data, presentes, bloqueios) para os anexos | Scrum Master | Por fazer |
| C2 | Registar cada utilização de IA no [ai-usage-log.md](ai-usage-log.md) | Todos | Em curso |
| C3 | Mostrar modelos e requisitos ao docente nas aulas e registar o feedback (recomendação 7) | | Por fazer |
| C4 | Preparar a apresentação do Sprint Review ao PO e ao cliente | | Por fazer |

## 4. Datas

| Data | O quê |
|---|---|
| 23/11/2026 | Início do Sprint 1 |
| | Sprint Planning |
| | Reunião com o cliente (dúvidas Q1–Q7) |
| | Sprint Review |
| 13/12/2026 | Fim do Sprint 1 |
| 14/12/2026 | Início do Sprint 2 |
