# Modelo de domínio – TP2, Sprint 1 (rascunho para validar)

**Autor:** Bruno Alves · **Data:** 02/12/2026 · **Estado:** rascunho, a validar com o professor
**Âmbito:** só o necessário para as 7 US do Sprint 1 (enunciado `docs/engreq_tp2_2026_27.pdf`, secção 1.3).
**Responde às críticas da defesa do TP1:** [RecomendacoesDefesaTP1PT.md](../RecomendacoesDefesaTP1PT.md) (pontos 1 a 4 e 6).

## Diagrama de classes

Modelo estático: só classes, atributos e associações. O comportamento (notificações, cálculo, entrega) fica nos diagramas de atividade.

Imagem gerada a partir do código abaixo: [ModeloDominioTP2.png](ModeloDominioTP2.png). A versão final para o relatório deve ser redesenhada em draw.io, com uma disposição mais limpa.

```mermaid
classDiagram
direction TB

%% ---------- Pessoas e AMAP ----------
class AMAP {
  name
  location: Address
}
class Person {
  name
  email: Email
}
class AMAPMembership {
  <<abstract>>
  since: Date
  status: MembershipStatus
}
class CoProducer
class AMAPManager
class Producer {
  farmName
  location: Address
}
class FarmMember {
  role: FarmRole
}
AMAPMembership <|-- CoProducer
AMAPMembership <|-- AMAPManager
Person "1" -- "0..*" AMAPMembership
AMAP "1" -- "0..*" AMAPMembership
Producer "0..*" -- "1..*" AMAP : supplies
Producer "1" -- "1..*" FarmMember
Person "1" -- "0..*" FarmMember

%% ---------- Catálogo (US1) ----------
class Item {
  name
  category: ItemCategory
}
class Product {
  <<abstract>>
  name
  description
  photo: Image
  internalNote [0..1]
  referencePrice: Money
  priceType: PriceType
  deliveryUnit: Unit
}
class SimpleProduct
class CompositeProduct
class CompositionLine {
  quantity: Quantity
}
Product <|-- SimpleProduct
Product <|-- CompositeProduct
Producer "1" -- "0..*" Item : produces
Producer "1" -- "0..*" Product : catalogue
Product "1" *-- "1..*" CompositionLine
CompositionLine "0..*" -- "1" Item

%% ---------- Período de subscrição (US2) ----------
class SubscriptionPeriod {
  name
  period: DateRange
  status: PeriodStatus
}
class DeliveryDate {
  date: Date
}
AMAP "1" -- "0..*" SubscriptionPeriod
SubscriptionPeriod "1" *-- "1..*" DeliveryDate

%% ---------- Oferta (US3) ----------
class Offer {
  status: OfferStatus
}
class OfferLine {
  price: Money
}
class PaymentOption {
  method: PaymentMethod
  instalments: Integer
}
Producer "1" -- "0..*" Offer
SubscriptionPeriod "1" -- "0..*" Offer
Offer "1" *-- "1..*" OfferLine
OfferLine "0..*" -- "1" Product
OfferLine "0..*" -- "1..*" DeliveryDate : delivered on
Offer "1" *-- "1..*" PaymentOption

%% ---------- Subscrição (US4) ----------
class Subscription {
  createdOn: Date
  status: SubscriptionStatus
}
class SubscriptionLine {
  quantity: Decimal
}
CoProducer "1" -- "0..*" Subscription
Subscription "0..*" -- "1" Offer
Subscription "0..*" -- "1" PaymentOption : chosen
Subscription "1" *-- "1..*" SubscriptionLine
SubscriptionLine "0..*" -- "1" OfferLine
SubscriptionLine "0..*" -- "1" DeliveryDate

%% ---------- Entrega (US6) ----------
class Delivery {
  status: DeliveryStatus
}
class DeliveredLine {
  deliveredQuantity: Decimal
}
Producer "1" -- "0..*" Delivery
DeliveryDate "1" -- "0..*" Delivery
Delivery "1" *-- "0..*" DeliveredLine
DeliveredLine "0..1" -- "1" SubscriptionLine

%% ---------- Valores a pagar / receber (US5) ----------
class Payment {
  date: Date
  amount: Money
  method: PaymentMethod
}
class AccountStatement {
  <<abstract>>
  openingBalance: Money
  amount: Money
  paid: Money
  closingBalance: Money
}
class CoProducerStatement
class ProducerStatement
AccountStatement <|-- CoProducerStatement
AccountStatement <|-- ProducerStatement
SubscriptionPeriod "1" -- "0..*" AccountStatement
CoProducerStatement "0..*" -- "1" CoProducer
ProducerStatement "0..*" -- "1" Producer
AccountStatement "0..1" -- "0..1" AccountStatement : previous period
Subscription "1" -- "0..*" Payment

%% ---------- Notificações (US2) ----------
class Notification {
  sentAt: DateTime
  type: NotificationType
}
Person "1" -- "0..*" Notification : receives
```

### Tipos de domínio e enumerações (nada de "Text" onde há regras)

| Tipo | Definição |
|---|---|
| `Money` | valor decimal + moeda (EUR) |
| `Quantity` | valor decimal + `Unit` |
| `DateRange` | data de início + data de fim (início ≤ fim) |
| `Unit` | KG, G, UNIT, DOZEN, BUNCH, LITRE |
| `PriceType` | FIXED (preço por unidade de entrega) · PER_KG (pesado na entrega, ajusta o valor) |
| `PaymentMethod` | BANK_TRANSFER, MBWAY, CASH |
| `FarmRole` | OWNER, FIELD_WORKER, PREPARATION **[hipótese, a validar]** |
| `ItemCategory` | VEGETABLE, FRUIT, DAIRY, OIL, WINE, BAKERY, OTHER |
| Estados | `PeriodStatus` (DRAFT, OPEN, CLOSED) · `OfferStatus` · `SubscriptionStatus` · `DeliveryStatus` (PLANNED, DELIVERED) |

## Decisões e porquê

| # | Decisão | Fonte / justificação |
|---|---|---|
| D1 | **Item** (o que se produz, sem preço) separado de **Produto** (o que se vende) | Crítica do professor: o cabaz tem de ser decomposto para saber "quantos kg de cenoura" (KPIs, produção). "Item" e não "Alimento" para não excluir produtos não alimentares |
| D2 | Produto **simples ou composto**; ambos são feitos de **linhas de composição** (item × quantidade). O simples tem uma só linha | US1. As linhas apontam para o Item e não para outro Produto porque o enunciado diz que os elementos do cabaz são *muitas vezes* (não sempre) vendidos isoladamente |
| D3 | Cada produto composto é de **um só produtor** | US1: "catálogo de produtos **que produzo**". Cabaz misto vai para o backlog |
| D4 | **Preço de referência** no Produto; preço do período na **Linha da oferta** | US1 ("preço de referência") e US3 |
| D5 | Época, frequência e datas ficam na **Oferta**, não no Produto | US3: o produtor escolhe as datas. Daniel Martins (Quinta da Serrinha): entregas trimestrais |
| D6 | `PriceType` PER_KG + `deliveredQuantity` na entrega | Peso variável (queijo, carne). US6: alterar quantidades entregues |
| D7 | **Produtor = exploração**, com membros e papéis | Crítica do professor: considerar quem apanha os produtos no campo. Papéis concretos **[hipótese]**: faltámos à reunião com a produção |
| D8 | Saldo transita através de `AccountStatement.previous period` | US5: "saldos que transitam de períodos anteriores" |
| D9 | **KPIs não são classes**: calculam-se (ex.: valor entregue por produtor = Σ DeliveredLine × preço) | US7. Ver tabela de KPIs abaixo |
| D10 | Nomes do enunciado: **Período de subscrição** (e não "Ciclo" do TP1) | Crítica 1: glossário e modelo com os mesmos nomes. Atualizar o glossário |

## O que o modelo permite calcular (prova de que chega para as US)

| Necessidade | Como se obtém |
|---|---|
| **Lista de colheita** por data (para quem trabalha no campo) | Σ SubscriptionLine.quantity × CompositionLine.quantity, agrupado por Item e DeliveryDate |
| **Lista de preparação** por coprodutor (pedido do Daniel Martins) | SubscriptionLine filtradas por Producer e DeliveryDate, agrupadas por CoProducer |
| KPI: valor entregue por produtor, por entrega e por período | Σ DeliveredLine.deliveredQuantity × OfferLine.price |
| KPI: valor médio subscrito por coprodutor, por entrega e por período | Σ SubscriptionLine.quantity × OfferLine.price ÷ nº de coprodutores |
| KPI: entregue vs. subscrito (falhas de produção) | DeliveredLine.deliveredQuantity − SubscriptionLine.quantity |

## Perguntas para validar hoje com o professor

1. A **composição do cabaz** é fixa no catálogo, ou muda em cada data de entrega (época)? Se mudar, acrescentamos uma composição por `DeliveryDate`.
2. O **produtor como exploração com vários membros e papéis** (D7) faz sentido para o Sprint 1, ou basta um utilizador por produtor?
3. Os **pagamentos** são feitos ao produtor ou à AMAP (que depois paga aos produtores)? Muda o `ProducerStatement`.
4. Um coprodutor faz **uma subscrição por oferta** (por produtor), ou uma só por período com vários produtores?
5. Há produtos com **peso variável** (preço ao kg acertado na entrega)?
