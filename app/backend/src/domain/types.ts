// Domain types for the product catalogue (US1). Names follow the domain model
// (docs/tp2/diagrams/domainModel/DomainModelTP2EN.md): no plain strings where a domain type belongs.

// Delivery units. ASSUMPTION A3 (to confirm with the group): this list is a first proposal, built from
// the products seen in TP1 (eggs by the dozen, vegetables by the kg, bread by the unit, olive oil by the litre).
export const UNITS = ['KG', 'G', 'L', 'ML', 'UNIT', 'DOZEN', 'BUNCH'] as const;
export type Unit = (typeof UNITS)[number];

export interface Quantity {
  amount: number; // > 0
  unit: Unit;
}

// Money is kept in cents (integers) to avoid floating-point errors. Only euros (TP1 NFR-14).
export interface Money {
  cents: number; // integer > 0
  currency: 'EUR';
}

export interface Producer {
  id: string;
  name: string; // a Producer is a farm (organisation), not a person (domain model D6)
}

export interface ProductFamily {
  id: string;
  name: string;
}

export interface ProductType {
  id: string;
  name: string;
  familyId: string;
}

// Product = what is produced (potato). Offer = what is sold (domain model D1).
export interface Product {
  id: string;
  producerId: string;
  name: string;
  description: string;
  photoUrl: string;
  typeId: string;
}

// SimpleOffer = one product in one packaging (500 g box, bunch, unit) with a reference price (D3).
export interface SimpleOffer {
  id: string;
  producerId: string;
  productId: string;
  packaging: Quantity;
  referencePrice: Money;
}

// A basket line points to a Product (not to a SimpleOffer): "2 kg of potato". So KPIs and the harvest
// list count products directly (domain model D4, Bruno 03/12).
export interface BasketLine {
  productId: string;
  quantity: Quantity;
}

// Basket = composite offer. Q1 was answered (professor, 02/12): the content changes on each delivery, so the
// domain model has one BasketComposition per delivery date. Dates only exist with US2, so for now the lines
// are stored on the basket itself (ASSUMPTION A1); they already point to a Product.
export interface Basket {
  id: string;
  producerId: string;
  name: string;
  description: string;
  photoUrl: string;
  referencePrice: Money;
  composition: BasketLine[];
}

export class DomainError extends Error {
  constructor(
    public readonly status: 404 | 422,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
