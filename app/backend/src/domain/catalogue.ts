import { randomUUID } from 'node:crypto';
import {
  type Basket,
  type BasketLine,
  DomainError,
  type Money,
  type Offer,
  type PackagingType,
  type Producer,
  type Product,
  type ProductFamily,
  type ProductType,
  type Quantity,
  type SimpleOffer,
  UNITS,
  type Unit,
} from './types.js';

// Storage port: the service does not know whether data lives in PostgreSQL or in memory (tests).
export interface CatalogueRepository {
  addProducer(p: Producer): Promise<Producer>;
  findProducer(id: string): Promise<Producer | undefined>;
  listProducers(): Promise<Producer[]>;
  updateProducer(p: Producer): Promise<Producer>;
  addFamily(f: ProductFamily): Promise<ProductFamily>;
  findFamily(id: string): Promise<ProductFamily | undefined>;
  listFamilies(): Promise<ProductFamily[]>;
  addType(t: ProductType): Promise<ProductType>;
  findType(id: string): Promise<ProductType | undefined>;
  listTypes(): Promise<ProductType[]>;
  addPackagingType(t: PackagingType): Promise<PackagingType>;
  findPackagingType(id: string): Promise<PackagingType | undefined>;
  listPackagingTypes(): Promise<PackagingType[]>;
  addProduct(p: Product): Promise<Product>;
  updateProduct(p: Product): Promise<Product>;
  findProduct(id: string): Promise<Product | undefined>;
  listProducts(producerId: string): Promise<Product[]>;
  addSimpleOffer(o: SimpleOffer): Promise<SimpleOffer>;
  updateSimpleOffer(o: SimpleOffer): Promise<SimpleOffer>;
  findSimpleOffer(id: string): Promise<SimpleOffer | undefined>;
  listSimpleOffers(producerId: string): Promise<SimpleOffer[]>;
  addBasket(b: Basket): Promise<Basket>;
  updateBasket(b: Basket): Promise<Basket>;
  findBasket(id: string): Promise<Basket | undefined>;
  listBaskets(producerId: string): Promise<Basket[]>;
  deleteProduct(id: string): Promise<void>;
  deleteSimpleOffer(id: string): Promise<void>;
  deleteBasket(id: string): Promise<void>;
}

// Which offers are used in a producer's period offers (US3): those cannot be deleted. Given by the US3 repository.
export interface OfferUsage {
  list(producerId: string): Promise<{ lines: { offerKind: 'simple' | 'composite'; offerId: string }[] }[]>;
}

export interface ProductInput {
  name?: unknown;
  description?: unknown;
  photoUrl?: unknown;
  typeId?: unknown;
  unit?: unknown;
}
export interface SimpleOfferInput {
  productId?: unknown;
  packaging?: unknown;
  packagingType?: unknown;
  referencePrice?: unknown;
}
export interface BasketInput {
  name?: unknown;
  description?: unknown;
  photoUrl?: unknown;
  referencePrice?: unknown;
  composition?: unknown;
}

const invalid = (code: string, message: string) => new DomainError(422, code, message);
const notFound = (what: string) => new DomainError(404, 'NOT_FOUND', `${what} not found`);

function text(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') throw invalid('INVALID_FIELD', `${field} is required`);
  return value.trim();
}

// Optional contact email (proposal P6): absent or null means "no email yet". A plain shape check only; whether the
// address exists is only known when an email is sent.
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function optionalEmail(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || value.trim().length > 254 || !EMAIL_SHAPE.test(value.trim())) {
    throw invalid('INVALID_EMAIL', 'email must be an email address, or null');
  }
  return value.trim();
}

// The farm's photo is optional (null or empty removes it).
function optionalPhotoUrl(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  return photoUrl(value);
}

// A photo is either one uploaded to the platform (/api/photos/<id>, see domain/photo.ts) or an http(s) address.
const UPLOADED_PHOTO = /^\/api\/photos\/[0-9a-f-]{36}$/;
function photoUrl(value: unknown): string {
  const url = text(value, 'photoUrl');
  if (UPLOADED_PHOTO.test(url)) return url;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('protocol');
  } catch {
    throw invalid('INVALID_FIELD', 'photoUrl must be an uploaded photo or an http(s) URL');
  }
  return url;
}

// Limits of the database columns: prices are INTEGER, quantities DECIMAL(12,3). Values outside them are
// rejected here (422) instead of being rounded or failing in PostgreSQL (500).
const MAX_CENTS = 2_147_483_647;
const MAX_AMOUNT = 1_000_000_000;

function money(value: unknown, field: string): Money {
  const cents = (value as { cents?: unknown } | undefined)?.cents;
  const currency = (value as { currency?: unknown } | undefined)?.currency ?? 'EUR';
  if (typeof cents !== 'number' || !Number.isInteger(cents) || cents <= 0 || cents > MAX_CENTS) {
    throw invalid('INVALID_PRICE', `${field}.cents must be a positive integer (euro cents) up to ${MAX_CENTS}`);
  }
  if (currency !== 'EUR') throw invalid('INVALID_PRICE', `${field}.currency must be EUR`);
  return { cents, currency: 'EUR' };
}

function quantity(value: unknown, field: string): Quantity {
  const amount = (value as { amount?: unknown } | undefined)?.amount;
  const unit = (value as { unit?: unknown } | undefined)?.unit;
  if (
    typeof amount !== 'number' ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount >= MAX_AMOUNT ||
    Math.round(amount * 1000) / 1000 !== amount
  ) {
    throw invalid('INVALID_QUANTITY', `${field}.amount must be greater than 0, below ${MAX_AMOUNT}, with at most 3 decimals`);
  }
  return { amount, unit: unitOf(unit, `${field}.unit`) };
}


function unitOf(value: unknown, field: string): Unit {
  if (typeof value !== 'string' || !(UNITS as readonly string[]).includes(value)) {
    throw invalid('INVALID_UNIT', `${field} must be one of ${UNITS.join(', ')}`);
  }
  return value as Unit;
}

// The lines of a basket composition: products of this producer, each once, in the product's own unit (D4). Used by the
// catalogue (the basket's usual composition, US1) and by the composition of one delivery date (US8, AC1 and AC6).
export async function basketLines(
  repo: Pick<CatalogueRepository, 'findProduct'>,
  producerId: string,
  raw: unknown,
  field: string,
): Promise<BasketLine[]> {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw invalid('EMPTY_COMPOSITION', 'a basket needs at least one line in its composition');
  }
  const seen = new Set<string>();
  const composition: BasketLine[] = [];
  for (const [i, item] of raw.entries()) {
    const productId = text((item as { productId?: unknown })?.productId, `${field}[${i}].productId`);
    const lineQuantity = quantity((item as { quantity?: unknown })?.quantity, `${field}[${i}].quantity`);
    if (seen.has(productId)) {
      throw invalid('DUPLICATE_LINE', `${field}[${i}] repeats a product already in the basket`);
    }
    seen.add(productId);
    const product = await repo.findProduct(productId);
    if (!product || product.producerId !== producerId) {
      throw invalid('UNKNOWN_PRODUCT', `${field}[${i}].productId is not a product of this producer`);
    }
    if (lineQuantity.unit !== product.unit) {
      throw invalid('UNIT_MISMATCH', `${field}[${i}].quantity.unit must be ${product.unit}, the unit of the product`);
    }
    composition.push({ productId, quantity: lineQuantity });
  }
  return composition;
}

// What the producer sees as its catalogue: the products it produces and the offers it sells.
export interface CatalogueView {
  products: Product[];
  simple: (Extract<Offer, { kind: 'simple' }> & { product?: Product })[];
  composite: Extract<Offer, { kind: 'composite' }>[];
}

export class CatalogueService {
  constructor(
    private readonly repo: CatalogueRepository,
    private readonly usage?: OfferUsage,
    // US8: whether a product is in the composition of some delivery date; such a product cannot be deleted either.
    private readonly inDateComposition?: (productId: string) => Promise<boolean>,
  ) {}

  // ---- reference data -------------------------------------------------------------------------
  async createProducer(input: { name?: unknown; email?: unknown; photoUrl?: unknown }): Promise<Producer> {
    return this.repo.addProducer({
      id: randomUUID(),
      name: text(input.name, 'name'),
      email: optionalEmail(input.email),
      photoUrl: optionalPhotoUrl(input.photoUrl),
    });
  }
  // Changes the farm's name or contact email; a field that is not sent keeps its value (proposal P6: producers
  // created before the email existed get one this way).
  async updateProducer(id: string, input: { name?: unknown; email?: unknown; photoUrl?: unknown }): Promise<Producer> {
    const current = await this.requireProducer(id);
    return this.repo.updateProducer({
      id,
      name: input.name === undefined ? current.name : text(input.name, 'name'),
      email: input.email === undefined ? current.email : optionalEmail(input.email),
      photoUrl: input.photoUrl === undefined ? current.photoUrl : optionalPhotoUrl(input.photoUrl),
    });
  }
  listProducers() {
    return this.repo.listProducers();
  }
  async getProducer(id: string): Promise<Producer> {
    return this.requireProducer(id);
  }

  async createFamily(input: { name?: unknown }): Promise<ProductFamily> {
    return this.repo.addFamily({ id: randomUUID(), name: text(input.name, 'name') });
  }
  listFamilies() {
    return this.repo.listFamilies();
  }
  async getFamily(id: string): Promise<ProductFamily> {
    const family = await this.repo.findFamily(id);
    if (!family) throw notFound('Product family');
    return family;
  }

  async createType(input: { name?: unknown; familyId?: unknown }): Promise<ProductType> {
    const name = text(input.name, 'name');
    const familyId = text(input.familyId, 'familyId');
    if (!(await this.repo.findFamily(familyId))) throw invalid('UNKNOWN_FAMILY', 'familyId does not exist');
    return this.repo.addType({ id: randomUUID(), name, familyId });
  }
  listTypes() {
    return this.repo.listTypes();
  }

  // Packaging types (Bruno, 09/12): shared by all farms; a name already used (in any case) is refused.
  async createPackagingType(input: { name?: unknown }): Promise<PackagingType> {
    const name = text(input.name, 'name');
    const all = await this.repo.listPackagingTypes();
    if (all.some((t) => t.name.toLocaleLowerCase('pt') === name.toLocaleLowerCase('pt'))) {
      throw new DomainError(409, 'PACKAGING_TYPE_EXISTS', `there is already a packaging type called ${name}`);
    }
    return this.repo.addPackagingType({ id: randomUUID(), name });
  }
  listPackagingTypes() {
    return this.repo.listPackagingTypes();
  }

  private async packagingTypeOf(value: unknown): Promise<string | null> {
    if (value === undefined || value === null || value === '') return null;
    if (typeof value !== 'string' || !(await this.repo.findPackagingType(value))) {
      throw invalid('INVALID_PACKAGING', 'packagingType must be the id of a packaging type, or null');
    }
    return value;
  }
  async getType(id: string): Promise<ProductType> {
    const type = await this.repo.findType(id);
    if (!type) throw notFound('Product type');
    return type;
  }

  // ---- catalogue of one producer ---------------------------------------------------------------
  private async requireProducer(producerId: string): Promise<Producer> {
    const producer = await this.repo.findProducer(producerId);
    if (!producer) throw notFound('Producer');
    return producer;
  }

  private async parseProduct(producerId: string, input: ProductInput): Promise<Omit<Product, 'id'>> {
    await this.requireProducer(producerId);
    const name = text(input.name, 'name');
    const description = text(input.description, 'description');
    const photo = photoUrl(input.photoUrl);
    const typeId = text(input.typeId, 'typeId');
    const unit = unitOf(input.unit, 'unit');
    if (!(await this.repo.findType(typeId))) throw invalid('UNKNOWN_TYPE', 'typeId does not exist');
    return { producerId, name, description, photoUrl: photo, typeId, unit };
  }

  async createProduct(producerId: string, input: ProductInput): Promise<Product> {
    return this.repo.addProduct({ id: randomUUID(), ...(await this.parseProduct(producerId, input)) });
  }

  // Editing keeps the id and the owner: a product never moves to another producer.
  async updateProduct(producerId: string, id: string, input: ProductInput): Promise<Product> {
    await this.requireProducer(producerId);
    const current = await this.repo.findProduct(id);
    if (!current || current.producerId !== producerId) throw notFound('Product');
    return this.repo.updateProduct({ id, ...(await this.parseProduct(producerId, input)) });
  }

  async listProducts(producerId: string) {
    await this.requireProducer(producerId);
    return this.repo.listProducts(producerId);
  }
  async getProduct(producerId: string, id: string): Promise<Product> {
    await this.requireProducer(producerId);
    const product = await this.repo.findProduct(id);
    if (!product || product.producerId !== producerId) throw notFound('Product');
    return product;
  }

  private async parseSimpleOffer(producerId: string, input: SimpleOfferInput): Promise<Omit<SimpleOffer, 'id'>> {
    await this.requireProducer(producerId);
    const productId = text(input.productId, 'productId');
    const packaging = quantity(input.packaging, 'packaging');
    const packagingType = await this.packagingTypeOf(input.packagingType);
    const referencePrice = money(input.referencePrice, 'referencePrice');
    const product = await this.repo.findProduct(productId);
    // domain model D5: a producer can only sell its own products
    if (!product || product.producerId !== producerId) {
      throw invalid('UNKNOWN_PRODUCT', 'productId is not a product of this producer');
    }
    return { producerId, productId, packaging, packagingType, referencePrice };
  }

  async createSimpleOffer(producerId: string, input: SimpleOfferInput): Promise<SimpleOffer> {
    return this.repo.addSimpleOffer({ id: randomUUID(), ...(await this.parseSimpleOffer(producerId, input)) });
  }

  async updateSimpleOffer(producerId: string, id: string, input: SimpleOfferInput): Promise<SimpleOffer> {
    await this.requireProducer(producerId);
    const current = await this.repo.findSimpleOffer(id);
    if (!current || current.producerId !== producerId) throw notFound('Simple offer');
    return this.repo.updateSimpleOffer({ id, ...(await this.parseSimpleOffer(producerId, input)) });
  }

  async listSimpleOffers(producerId: string) {
    await this.requireProducer(producerId);
    return this.repo.listSimpleOffers(producerId);
  }
  async getSimpleOffer(producerId: string, id: string): Promise<SimpleOffer> {
    await this.requireProducer(producerId);
    const offer = await this.repo.findSimpleOffer(id);
    if (!offer || offer.producerId !== producerId) throw notFound('Simple offer');
    return offer;
  }

  private async parseBasket(producerId: string, input: BasketInput): Promise<Omit<Basket, 'id'>> {
    await this.requireProducer(producerId);
    const name = text(input.name, 'name');
    const description = text(input.description, 'description');
    const photo = photoUrl(input.photoUrl);
    const referencePrice = money(input.referencePrice, 'referencePrice');
    const composition = await basketLines(this.repo, producerId, input.composition, 'composition');
    return { producerId, name, description, photoUrl: photo, referencePrice, composition };
  }

  async createBasket(producerId: string, input: BasketInput): Promise<Basket> {
    return this.repo.addBasket({ id: randomUUID(), ...(await this.parseBasket(producerId, input)) });
  }

  async updateBasket(producerId: string, id: string, input: BasketInput): Promise<Basket> {
    await this.requireProducer(producerId);
    const current = await this.repo.findBasket(id);
    if (!current || current.producerId !== producerId) throw notFound('Basket');
    return this.repo.updateBasket({ id, ...(await this.parseBasket(producerId, input)) });
  }

  async listBaskets(producerId: string) {
    await this.requireProducer(producerId);
    return this.repo.listBaskets(producerId);
  }
  async getBasket(producerId: string, id: string): Promise<Basket> {
    await this.requireProducer(producerId);
    const basket = await this.repo.findBasket(id);
    if (!basket || basket.producerId !== producerId) throw notFound('Basket');
    return basket;
  }

  // ---- deleting (Bruno, 09/12) -----------------------------------------------------------------------
  // Something still in use cannot disappear (assumption A8): a product sold in a simple offer or in a basket, or an
  // offer in a period offer (US3), gives 409; the producer changes or removes what uses it first.
  async deleteProduct(producerId: string, id: string): Promise<void> {
    await this.getProduct(producerId, id);
    const [offers, baskets] = await Promise.all([this.repo.listSimpleOffers(producerId), this.repo.listBaskets(producerId)]);
    if (offers.some((o) => o.productId === id) || baskets.some((b) => b.composition.some((l) => l.productId === id))) {
      throw new DomainError(409, 'PRODUCT_IN_USE', 'the product is sold in a simple offer or a basket');
    }
    if (await this.inDateComposition?.(id)) {
      throw new DomainError(409, 'PRODUCT_IN_USE', 'the product is in the composition of a basket on a delivery date');
    }
    await this.repo.deleteProduct(id);
  }

  async deleteSimpleOffer(producerId: string, id: string): Promise<void> {
    await this.getSimpleOffer(producerId, id);
    await this.refuseIfInPeriodOffer(producerId, 'simple', id);
    await this.repo.deleteSimpleOffer(id);
  }

  async deleteBasket(producerId: string, id: string): Promise<void> {
    await this.getBasket(producerId, id);
    await this.refuseIfInPeriodOffer(producerId, 'composite', id);
    await this.repo.deleteBasket(id);
  }

  private async refuseIfInPeriodOffer(producerId: string, kind: 'simple' | 'composite', id: string) {
    const periodOffers = (await this.usage?.list(producerId)) ?? [];
    if (periodOffers.some((po) => po.lines.some((l) => l.offerKind === kind && l.offerId === id))) {
      throw new DomainError(409, 'OFFER_IN_USE', 'the offer is part of a period offer');
    }
  }

  // The catalogue as the producer sees it: its products (also those only used in baskets) and its offers.
  async catalogue(producerId: string): Promise<CatalogueView> {
    await this.requireProducer(producerId);
    const [products, simpleOffers, baskets] = await Promise.all([
      this.repo.listProducts(producerId),
      this.repo.listSimpleOffers(producerId),
      this.repo.listBaskets(producerId),
    ]);
    const byId = new Map(products.map((p) => [p.id, p]));
    return {
      products,
      simple: simpleOffers.map((o) => ({ kind: 'simple' as const, ...o, product: byId.get(o.productId) })),
      composite: baskets.map((b) => ({ kind: 'composite' as const, ...b })),
    };
  }
}
