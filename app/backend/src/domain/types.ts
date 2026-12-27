// Domain types for the product catalogue (US1). Names follow the domain model
// (docs/tp2/diagrams/domainModel/DomainModelTP2EN.md): no plain strings where a domain type belongs.

// Delivery units. ASSUMPTION A3 (to confirm with the group): this list is a first proposal, built from
// the products seen in TP1 (eggs by the dozen, vegetables by the kg, bread by the unit, olive oil by the litre).
export const UNITS = ['KG', 'G', 'L', 'ML', 'UNIT', 'DOZEN', 'BUNCH'] as const;
export type Unit = (typeof UNITS)[number];

// How a simple offer is packed (Bruno, 09/12: "a bag of potatoes"). Optional: null = sold loose. The content stays a
// Quantity in a unit (a 5 kg bag), so the harvest list and the KPIs can still add up kilos.
// Shared by all farms, like product families and types; producers can add new ones (Bruno, 09/12). The first six
// have fixed ids so the screens can translate them; a new one is shown with the name it was given.
export interface PackagingType {
  id: string;
  name: string;
}
export const BUILT_IN_PACKAGING_TYPES: PackagingType[] = [
  { id: 'BAG', name: 'saco' },
  { id: 'BOX', name: 'caixa' },
  { id: 'TRAY', name: 'cuvete' },
  { id: 'JAR', name: 'frasco' },
  { id: 'BOTTLE', name: 'garrafa' },
  { id: 'NET', name: 'rede' },
];

export interface Quantity {
  amount: number; // > 0, at most 3 decimals, below 1 000 000 000 (database column DECIMAL(12,3))
  unit: Unit;
}

// Money is kept in cents (integers) to avoid floating-point errors. Only euros (TP1 NFR-14).
export interface Money {
  cents: number; // integer > 0 and at most 2 147 483 647 (database column INTEGER)
  currency: 'EUR';
}

export interface Producer {
  id: string;
  name: string; // a Producer is a farm (organisation), not a person (domain model D6)
  // The farm's contact address for notifications (proposal P6, 09/12); null when not given yet.
  // When the farm's people exist (FarmMember, task T6), they are notified too.
  email: string | null;
  // The farm's photo or logo (Bruno, 09/12), shown on the FAIR screen; optional, like the email.
  photoUrl: string | null;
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
  // Base unit in which the product is counted (code review 07/12, Bruno): basket lines must use it, so
  // quantities of one product can be added up for KPIs and the harvest list (domain model D4).
  unit: Unit;
}

// SimpleOffer = one product in one packaging (500 g box, bunch, unit) with a reference price (D3).
export interface SimpleOffer {
  id: string;
  producerId: string;
  productId: string;
  packaging: Quantity;
  packagingType: string | null; // id of a PackagingType (bag, box, jar...), or null when sold loose
  referencePrice: Money;
}

// A basket line points to a Product, in the product's base unit (not to a SimpleOffer): "2 kg of potato". So KPIs and the harvest
// list count products directly (domain model D4, Bruno 03/12).
export interface BasketLine {
  productId: string;
  quantity: Quantity;
}

// Basket = composite offer. Q1 was answered (professor, 02/12): the content changes on each delivery, so the
// domain model has one BasketComposition per delivery date (US8, domain/basketComposition.ts). The lines stored on
// the basket itself are its usual composition, used on the dates without their own (US8, Q-US8-1, provisional).
export interface Basket {
  id: string;
  producerId: string;
  name: string;
  description: string;
  photoUrl: string;
  referencePrice: Money;
  composition: BasketLine[];
}

// Offer = what is sold (domain model D1): a SimpleOffer or a Basket. `kind` tells them apart in API responses.
// A basket is always delivered as one unit (code review 07/12, Bruno), so it has no delivery unit of its own.
export type Offer = ({ kind: 'simple' } & SimpleOffer) | ({ kind: 'composite' } & Basket);

export class DomainError extends Error {
  constructor(
    public readonly status: 401 | 403 | 404 | 409 | 422 | 503, // 403 and 409 used by US2 (subscription periods), 401 by T6, 503 by US4 payments (off, or Stripe refused or unreachable)
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
