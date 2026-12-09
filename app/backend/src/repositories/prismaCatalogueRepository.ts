import type { PrismaClient } from '@prisma/client';
import type { CatalogueRepository } from '../domain/catalogue.js';
import type { Basket, PackagingType, Producer, Product, ProductFamily, ProductType, SimpleOffer, Unit } from '../domain/types.js';

// PostgreSQL storage (Prisma). Same contract as the in-memory repository used in the tests.
type OfferRow = {
  id: string;
  producerId: string;
  productId: string;
  packagingAmount: { toString(): string };
  packagingUnit: Unit;
  packagingType: string | null;
  referencePriceCents: number;
};

const toOffer = (r: OfferRow): SimpleOffer => ({
  id: r.id,
  producerId: r.producerId,
  productId: r.productId,
  packaging: { amount: Number(r.packagingAmount), unit: r.packagingUnit },
  packagingType: r.packagingType,
  referencePrice: { cents: r.referencePriceCents, currency: 'EUR' },
});

export class PrismaCatalogueRepository implements CatalogueRepository {
  constructor(private readonly db: PrismaClient) {}

  async addProducer(p: Producer) {
    return this.db.producer.create({ data: p });
  }
  async findProducer(id: string) {
    return (await this.db.producer.findUnique({ where: { id } })) ?? undefined;
  }
  updateProducer(p: Producer) {
    return this.db.producer.update({ where: { id: p.id }, data: { name: p.name, email: p.email, photoUrl: p.photoUrl } });
  }
  listProducers() {
    return this.db.producer.findMany({ orderBy: { name: 'asc' } });
  }

  async addFamily(f: ProductFamily) {
    return this.db.productFamily.create({ data: f });
  }
  async findFamily(id: string) {
    return (await this.db.productFamily.findUnique({ where: { id } })) ?? undefined;
  }
  listFamilies() {
    return this.db.productFamily.findMany({ orderBy: { name: 'asc' } });
  }

  async addType(t: ProductType) {
    return this.db.productType.create({ data: t });
  }
  async findType(id: string) {
    return (await this.db.productType.findUnique({ where: { id } })) ?? undefined;
  }
  addPackagingType(t: PackagingType) {
    return this.db.packagingType.create({ data: t });
  }
  async findPackagingType(id: string) {
    return (await this.db.packagingType.findUnique({ where: { id } })) ?? undefined;
  }
  listPackagingTypes() {
    return this.db.packagingType.findMany({ orderBy: { name: 'asc' } });
  }
  listTypes() {
    return this.db.productType.findMany({ orderBy: { name: 'asc' } });
  }

  async addProduct(p: Product) {
    return this.db.product.create({ data: p });
  }
  async updateProduct(p: Product) {
    return this.db.product.update({ where: { id: p.id }, data: p });
  }
  async findProduct(id: string) {
    return (await this.db.product.findUnique({ where: { id } })) ?? undefined;
  }
  listProducts(producerId: string) {
    return this.db.product.findMany({ where: { producerId }, orderBy: { name: 'asc' } });
  }

  async addSimpleOffer(o: SimpleOffer) {
    const row = await this.db.simpleOffer.create({
      data: {
        id: o.id,
        producerId: o.producerId,
        productId: o.productId,
        packagingAmount: o.packaging.amount,
        packagingUnit: o.packaging.unit,
        packagingType: o.packagingType,
        referencePriceCents: o.referencePrice.cents,
      },
    });
    return toOffer(row);
  }
  async updateSimpleOffer(o: SimpleOffer) {
    const row = await this.db.simpleOffer.update({
      where: { id: o.id },
      data: {
        productId: o.productId,
        packagingAmount: o.packaging.amount,
        packagingUnit: o.packaging.unit,
        packagingType: o.packagingType,
        referencePriceCents: o.referencePrice.cents,
      },
    });
    return toOffer(row);
  }
  async findSimpleOffer(id: string) {
    const row = await this.db.simpleOffer.findUnique({ where: { id } });
    return row ? toOffer(row) : undefined;
  }
  async listSimpleOffers(producerId: string) {
    return (await this.db.simpleOffer.findMany({ where: { producerId }, orderBy: { id: 'asc' } })).map(toOffer);
  }

  async addBasket(b: Basket) {
    await this.db.basket.create({
      data: {
        id: b.id,
        producerId: b.producerId,
        name: b.name,
        description: b.description,
        photoUrl: b.photoUrl,
        referencePriceCents: b.referencePrice.cents,
        composition: {
          create: b.composition.map((l) => ({
            productId: l.productId,
            amount: l.quantity.amount,
            unit: l.quantity.unit,
          })),
        },
      },
    });
    return b;
  }
  async updateBasket(b: Basket) {
    // the composition is replaced as a whole, in one transaction
    await this.db.$transaction([
      this.db.basketLine.deleteMany({ where: { basketId: b.id } }),
      this.db.basket.update({
        where: { id: b.id },
        data: {
          name: b.name,
          description: b.description,
          photoUrl: b.photoUrl,
          referencePriceCents: b.referencePrice.cents,
          composition: {
            create: b.composition.map((l) => ({
              productId: l.productId,
              amount: l.quantity.amount,
              unit: l.quantity.unit,
            })),
          },
        },
      }),
    ]);
    return b;
  }
  // The service checks first that nothing uses what is deleted (409); basket lines go with their basket.
  async deleteProduct(id: string) {
    await this.db.product.delete({ where: { id } });
  }
  async deleteSimpleOffer(id: string) {
    await this.db.simpleOffer.delete({ where: { id } });
  }
  async deleteBasket(id: string) {
    await this.db.basket.delete({ where: { id } });
  }
  async findBasket(id: string) {
    return (await this.listBasketsWhere({ id }))[0];
  }
  async listBaskets(producerId: string) {
    return this.listBasketsWhere({ producerId });
  }
  private async listBasketsWhere(where: { id?: string; producerId?: string }) {
    const rows = await this.db.basket.findMany({
      where,
      include: { composition: true },
      orderBy: { name: 'asc' },
    });
    return rows.map(
      (r): Basket => ({
        id: r.id,
        producerId: r.producerId,
        name: r.name,
        description: r.description,
        photoUrl: r.photoUrl,
        referencePrice: { cents: r.referencePriceCents, currency: 'EUR' },
        composition: r.composition.map((l) => ({
          productId: l.productId,
          quantity: { amount: Number(l.amount), unit: l.unit },
        })),
      }),
    );
  }
}
