# Modelo de domínio – TP2, Sprint 1

**Autor:** Bruno Alves · **Atualizado em:** 02/12/2026 · **Estado:** validado com o professor em 02/12/2026 (catálogo e produtor); falta validar com o cliente as perguntas abertas
**Âmbito:** o necessário para as 7 US do Sprint 1 ([enunciado](../../../briefs/engreq_tp2_2026_27.pdf), secção 1.3). Responde à tarefa T3 do [plano do Sprint 1](../../Sprint1PlanEN.md) e às [recomendações da defesa do TP1](../../recommendations/RecomendacoesDefesaTP1PT.md) (pontos 1 a 4 e 6).
**Ficheiros:** [diagrama editável (draw.io)](DomainModelTP2EN.drawio) · [imagem](DomainModelTP2EN.png) · [PDF](ModeloDominioTP2.pdf) · [Word com explicação](ModeloDominioTP2.docx)

![Modelo de domínio do Sprint 1](DomainModelTP2EN.png)

Modelo estático: só classes e associações, sem atributos (os atributos e os seus tipos ficam numa tabela à parte, a fazer). O comportamento (notificações, cálculos, entrega) fica nos diagramas de atividade.

## Como se lê

| Área (cor) | Classes | US |
|---|---|---|
| Plataforma (lilás) | **FAIRAdministrator** autoriza cada AMAP: a plataforma aloja várias AMAP (objetivo do enunciado, NFR-22) | — |
| Pessoas (rosa) | **Person** pode ser AMAPManager, CoProducer, FarmMember ou FAIRAdministrator. **Producer** é a exploração (organização), não uma pessoa. Cada Producer define os seus **FarmRole** (conjuntos de permissões) e atribui-os às pessoas que lá trabalham | US1, US3, US6 |
| Catálogo (laranja) | **Product** = o que se produz (batata), classificado por **ProductType** e **ProductFamily**. **Offer** = o que se vende: **SimpleOffer** (um produto numa embalagem, ex.: caixa de 500 g) ou **Basket** (cabaz de legumes), que tem uma **BasketComposition** por data de entrega, feita de **BasketLines** (SimpleOffer × quantidade) | US1 |
| Período e oferta (verde) | **SubscriptionPeriod** com as suas **DeliveryDates**. **PeriodOffer** = o que um produtor oferece num período, com **PeriodOfferLines** (oferta × datas) e **PaymentOptions** | US2, US3 |
| Subscrição e contas (azul) | **Subscription** com **SubscriptionLines** (linha da oferta × data, quantidade subscrita e entregue), **Payments** e a forma de pagamento escolhida. **AccountStatement** guarda o saldo que transita para o período seguinte | US4, US5, US6 |

**Calculado, não guardado:** KPIs (US7), lista de colheita (BasketLines × subscrições, por Product e data) e lista de preparação (por coprodutor).

## Decisões e porquê

| # | Decisão | Fonte |
|---|---|---|
| D1 | **Product** (o que se produz) separado de **Offer** (o que se vende) | Professor, 02/12; crítica da defesa: decompor o cabaz para calcular "quantos kg de batata" (KPIs, produção) |
| D2 | **ProductFamily** e **ProductType** como classes, não texto | Professor, 02/12: filtros de pesquisa e KPIs |
| D3 | **SimpleOffer** = produto + embalagem (caixa de 500 g, molho, unidade); um tamanho diferente é outra SimpleOffer | Professor, 02/12; substitui a *Variant* do TP1 |
| D4 | **Basket** abstrato com uma **BasketComposition** por data; as linhas apontam para SimpleOffers, umas ao peso e outras à unidade | Professor, 02/12; US1 (cabaz composto); RF04 do TP1 (composição em cada entrega) |
| D5 | Cada cabaz é de **um só produtor** | US1: "catálogo de produtos **que produzo**" |
| D6 | **Producer = exploração**, com **FarmRoles configuráveis** atribuídos às pessoas | Professor, 02/12; crítica da defesa: considerar quem trabalha no campo |
| D7 | **PeriodOffer** para a oferta da US3, porque "Offer" passou a ser o que se vende | Evitar dois conceitos com o mesmo nome |
| D8 | Época, frequência e datas ficam na **PeriodOffer**, não no catálogo | US3: o produtor escolhe as datas; Daniel Martins (Quinta da Serrinha): entregas trimestrais |
| D9 | Quantidade subscrita e entregue na **SubscriptionLine** | US6: alterar quantidades entregues face ao subscrito |
| D10 | O saldo transita através do **AccountStatement** | US5: "saldos que transitam de períodos anteriores" |
| D11 | Fora do Sprint 1 (backlog): cobrança da FAIR, exclusões/alergias e substituições por coprodutor | Nenhuma das 7 US as pede |

## Nomes face ao glossário do TP1 (atualizar o glossário)

| TP1 | TP2 | Porquê |
|---|---|---|
| Cycle | SubscriptionPeriod | Nome do enunciado do TP2 ("período de subscrição") |
| Basket / Basket contents | Basket / BasketComposition | O conteúdo passa a ser uma classe por data |
| Variant | SimpleOffer | Cada embalagem/tamanho é uma oferta |
| — | Product, ProductType, ProductFamily, Offer, PeriodOffer, FarmMember, FarmRole | Termos novos |

## Perguntas ainda em aberto (para o cliente)

1. Os coprodutores pagam ao produtor ou à AMAP, que depois paga aos produtores? (afeta o AccountStatement)
2. Há produtos com peso variável (preço ao kg acertado na entrega)?
3. Que permissões mínimas precisam os FarmRoles no Sprint 1?
4. As exclusões (alergias) entram já no Sprint 1 ou ficam no backlog?
