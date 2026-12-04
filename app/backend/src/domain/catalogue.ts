import { randomUUID } from 'node:crypto';
import {
  type Basket,
  type BasketLine,
  DomainError,
  type Money,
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
  addFamily(f: ProductFamily): Promise<ProductFamily>;
  findFamily(id: string): Promise<ProductFamily | undefined>;
  listFamilies(): Promise<ProductFamily[]>;
  addType(t: ProductType): Promise<ProductType>;
  findType(id: string): Promise<ProductType | undefined>;
  listTypes(): Promise<ProductType[]>;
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
}

export interface ProductInput {
  name?: unknown;
  description?: unknown;
  photoUrl?: unknown;
  typeId?: unknown;
}
export interface SimpleOfferInput {
  productId?: unknown;
  packaging?: unknown;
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

function photoUrl(value: unknown): string {
  const url = text(value, 'photoUrl');
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('protocol');
  } catch {
    throw invalid('INVALID_FIELD', 'photoUrl must be an http(s) URL');
  }
  return url;
}

function money(value: unknown, field: string): Money {
  const cents = (value as { cents?: unknown } | undefined)?.cents;
  const currency = (value as { currency?: unknown } | undefined)?.currency ?? 'EUR';
  if (typeof cents !== 'number' || !Number.isInteger(cents) || cents <= 0) {
    throw invalid('INVALID_PRICE', `${field}.cents must be a positive integer (euro cents)`);
  }
  if (currency !== 'EUR') throw invalid('INVALID_PRICE', `${field}.currency must be EUR`);
  return { cents, currency: 'EUR' };
}

function quantity(value: unknown, field: string): Quantity {
  const amount = (value as { amount?: unknown } | undefined)?.amount;
  const unit = (value as { unit?: unknown } | undefined)?.unit;
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
    throw invalid('INVALID_QUANTITY', `${field}.amount must be a number greater than 0`);
  }
  if (typeof unit !== 'string' || !(UNITS as readonly string[]).includes(unit)) {
    throw invalid('INVALID_UNIT', `${field}.unit must be one of ${UNITS.join(', ')}`);
  }
  return { amount, unit: unit as Unit };
}

export class CatalogueService {
  constructor(private readonly repo: CatalogueRepository) {}

  // ---- reference data -------------------------------------------------------------------------
  async createProducer(input: { name?: unknown }): Promise<Producer> {
    return this.repo.addProducer({ id: randomUUID(), name: text(input.name, 'name') });
  }
  listProducers() {
    return this.repo.listProducers();
  }

  async createFamily(input: { name?: unknown }): Promise<ProductFamily> {
    return this.repo.addFamily({ id: randomUUID(), name: text(input.name, 'name') });
  }
  listFamilies() {
    return this.repo.listFamilies();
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

  // ---- catalogue of one producer ---------------------------------------------------------------
  private async requireProducer(producerId: string): Promise<Producer> {
    const producer = await this.repo.findProducer(producerId);
    if (!producer) throw notFound('Producer');
    return producer;
  }

  private async parseProduct(
    producerId: string,
    input: { name?: unknown; description?: unknown; photoUrl?: unknown; typeId?: unknown },
  ): Promise<Omit<Product, 'id'>> {
    await this.requireProducer(producerId);
    const name = text(input.name, 'name');
    const description = text(input.description, 'description');
    const photo = photoUrl(input.photoUrl);
    const typeId = text(input.typeId, 'typeId');
    if (!(await this.repo.findType(typeId))) throw invalid('UNKNOWN_TYPE', 'typeId does not exist');
    return { producerId, name, description, photoUrl: photo, typeId };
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

  private async parseSimpleOffer(producerId: string, input: SimpleOfferInput): Promise<Omit<SimpleOffer, 'id'>> {
    await this.requireProducer(producerId);
    const productId = text(input.productId, 'productId');
    const packaging = quantity(input.packaging, 'packaging');
    const referencePrice = money(input.referencePrice, 'referencePrice');
    const product = await this.repo.findProduct(productId);
    // domain model D5: a producer can only sell its own products
    if (!product || product.producerId !== producerId) {
      throw invalid('UNKNOWN_PRODUCT', 'productId is not a product of this producer');
    }
    return { producerId, productId, packaging, referencePrice };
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

  private async parseBasket(producerId: string, input: BasketInput): Promise<Omit<Basket, 'id'>> {
    await this.requireProducer(producerId);
    const name = text(input.name, 'name');
    const description = text(input.description, 'description');
    const photo = photoUrl(input.photoUrl);
    const referencePrice = money(input.referencePrice, 'referencePrice');
    if (!Array.isArray(input.composition) || input.composition.length === 0) {
      throw invalid('EMPTY_COMPOSITION', 'a basket needs at least one line in its composition');
    }
    const seen = new Set<string>();
    const composition: BasketLine[] = [];
    for (const [i, raw] of input.composition.entries()) {
      const simpleOfferId = text((raw as { simpleOfferId?: unknown })?.simpleOfferId, `composition[${i}].simpleOfferId`);
      const lineQuantity = quantity((raw as { quantity?: unknown })?.quantity, `composition[${i}].quantity`);
      if (seen.has(simpleOfferId)) {
        throw invalid('DUPLICATE_LINE', `composition[${i}] repeats an offer already in the basket`);
      }
      seen.add(simpleOfferId);
      const offer = await this.repo.findSimpleOffer(simpleOfferId);
      if (!offer || offer.producerId !== producerId) {
        throw invalid('UNKNOWN_OFFER', `composition[${i}].simpleOfferId is not an offer of this producer`);
      }
      composition.push({ simpleOfferId, quantity: lineQuantity });
    }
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

  // The catalogue as the producer sees it: simple and composite offers together.
  async catalogue(producerId: string) {
    await this.requireProducer(producerId);
    const [products, simpleOffers, baskets] = await Promise.all([
      this.repo.listProducts(producerId),
      this.repo.listSimpleOffers(producerId),
      this.repo.listBaskets(producerId),
    ]);
    const byId = new Map(products.map((p) => [p.id, p]));
    return {
      simple: simpleOffers.map((o) => ({ kind: 'simple' as const, ...o, product: byId.get(o.productId) })),
      composite: baskets.map((b) => ({ kind: 'composite' as const, ...b })),
    };
  }
}
