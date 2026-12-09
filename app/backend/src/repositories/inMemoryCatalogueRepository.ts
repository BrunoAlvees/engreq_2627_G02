import type { CatalogueRepository } from '../domain/catalogue.js';
import { BUILT_IN_PACKAGING_TYPES, type Basket, type PackagingType, type Producer, type Product, type ProductFamily, type ProductType, type SimpleOffer } from '../domain/types.js';

// In-memory storage used by the automated tests (no database needed).
export class InMemoryCatalogueRepository implements CatalogueRepository {
  private producers: Producer[] = [];
  private families: ProductFamily[] = [];
  private types: ProductType[] = [];
  private packagingTypes: PackagingType[] = BUILT_IN_PACKAGING_TYPES.map((t) => ({ ...t })); // as the migration does
  private products: Product[] = [];
  private offers: SimpleOffer[] = [];
  private baskets: Basket[] = [];

  async addProducer(p: Producer) {
    this.producers.push(p);
    return p;
  }
  async findProducer(id: string) {
    return this.producers.find((p) => p.id === id);
  }
  async listProducers() {
    return [...this.producers];
  }
  async updateProducer(p: Producer) {
    this.producers = this.producers.map((x) => (x.id === p.id ? p : x));
    return p;
  }
  async addFamily(f: ProductFamily) {
    this.families.push(f);
    return f;
  }
  async findFamily(id: string) {
    return this.families.find((f) => f.id === id);
  }
  async listFamilies() {
    return [...this.families];
  }
  async addType(t: ProductType) {
    this.types.push(t);
    return t;
  }
  async findType(id: string) {
    return this.types.find((t) => t.id === id);
  }
  async addPackagingType(t: PackagingType) {
    this.packagingTypes.push(t);
    return t;
  }
  async findPackagingType(id: string) {
    return this.packagingTypes.find((t) => t.id === id);
  }
  async listPackagingTypes() {
    return [...this.packagingTypes];
  }
  async listTypes() {
    return [...this.types];
  }
  async addProduct(p: Product) {
    this.products.push(p);
    return p;
  }
  async updateProduct(p: Product) {
    this.products = this.products.map((x) => (x.id === p.id ? p : x));
    return p;
  }
  async findProduct(id: string) {
    return this.products.find((p) => p.id === id);
  }
  async listProducts(producerId: string) {
    return this.products.filter((p) => p.producerId === producerId);
  }
  async addSimpleOffer(o: SimpleOffer) {
    this.offers.push(o);
    return o;
  }
  async updateSimpleOffer(o: SimpleOffer) {
    this.offers = this.offers.map((x) => (x.id === o.id ? o : x));
    return o;
  }
  async findSimpleOffer(id: string) {
    return this.offers.find((o) => o.id === id);
  }
  async listSimpleOffers(producerId: string) {
    return this.offers.filter((o) => o.producerId === producerId);
  }
  async addBasket(b: Basket) {
    this.baskets.push(b);
    return b;
  }
  async updateBasket(b: Basket) {
    this.baskets = this.baskets.map((x) => (x.id === b.id ? b : x));
    return b;
  }
  async findBasket(id: string) {
    return this.baskets.find((b) => b.id === id);
  }
  async listBaskets(producerId: string) {
    return this.baskets.filter((b) => b.producerId === producerId);
  }
  async deleteProduct(id: string) {
    this.products = this.products.filter((p) => p.id !== id);
  }
  async deleteSimpleOffer(id: string) {
    this.offers = this.offers.filter((o) => o.id !== id);
  }
  async deleteBasket(id: string) {
    this.baskets = this.baskets.filter((b) => b.id !== id);
  }
}
