import { Prisma, type PrismaClient } from '@prisma/client';
import { alreadySubscribed, type Subscription, type SubscriptionLine, type SubscriptionRepository } from '../domain/subscription.js';
import type { OfferKind } from '../domain/periodOffer.js';

// US4 subscriptions in PostgreSQL (Prisma). Same contract as the in-memory repository used in the tests.
// A line points to the catalogue offer (SimpleOffer or Basket) and the DeliveryDate, not to the PeriodOfferLine row,
// whose id changes when the producer saves the offer (US3).
const include = {
  lines: { include: { deliveryDate: true } },
  coProducer: { include: { person: true } },
  periodOffer: true,
} as const;
type Row = Prisma.SubscriptionGetPayload<{ include: typeof include }>;

const toSubscription = (r: Row): Subscription => ({
  id: r.id,
  periodId: r.periodOffer.periodId,
  periodOfferId: r.periodOfferId,
  producerId: r.periodOffer.producerId,
  coProducer: { id: r.coProducerId, name: r.coProducer.person.name },
  paymentOptionId: r.paymentOptionId,
  createdAt: r.createdAt,
  lines: [...r.lines]
    .sort((a, b) => a.deliveryDate.date.getTime() - b.deliveryDate.date.getTime() || a.position - b.position)
    .map(
      (l): SubscriptionLine => ({
        offerKind: (l.simpleOfferId ? 'simple' : 'composite') as OfferKind,
        offerId: (l.simpleOfferId ?? l.basketId) as string,
        deliveryDateId: l.deliveryDateId,
        subscribedQuantity: l.subscribedQuantity,
        deliveredQuantity: l.deliveredQuantity,
        referencePrice: { cents: l.referencePriceCents, currency: 'EUR' },
      }),
    ),
});

const linesData = (lines: SubscriptionLine[]) =>
  lines.map((l, position) => ({
    id: globalThis.crypto.randomUUID(),
    position,
    simpleOfferId: l.offerKind === 'simple' ? l.offerId : null,
    basketId: l.offerKind === 'composite' ? l.offerId : null,
    deliveryDateId: l.deliveryDateId,
    subscribedQuantity: l.subscribedQuantity,
    deliveredQuantity: l.deliveredQuantity,
    referencePriceCents: l.referencePrice.cents,
  }));

export class PrismaSubscriptionRepository implements SubscriptionRepository {
  constructor(private readonly db: PrismaClient) {}

  async add(s: Subscription) {
    try {
      const row = await this.db.subscription.create({
        data: {
          id: s.id,
          coProducerId: s.coProducer.id,
          periodOfferId: s.periodOfferId,
          paymentOptionId: s.paymentOptionId,
          createdAt: s.createdAt,
          lines: { create: linesData(s.lines) },
        },
        include,
      });
      return toSubscription(row);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw alreadySubscribed();
      throw e;
    }
  }
  async update(s: Subscription) {
    const row = await this.db.$transaction(async (tx) => {
      await tx.subscriptionLine.deleteMany({ where: { subscriptionId: s.id } });
      return tx.subscription.update({
        where: { id: s.id },
        data: { paymentOptionId: s.paymentOptionId, lines: { create: linesData(s.lines) } },
        include,
      });
    });
    return toSubscription(row);
  }
  async delete(id: string) {
    await this.db.subscription.delete({ where: { id } });
  }
  async find(id: string) {
    const row = await this.db.subscription.findUnique({ where: { id }, include });
    return row ? toSubscription(row) : undefined;
  }
  async listByPeriod(periodId: string) {
    const rows = await this.db.subscription.findMany({ where: { periodOffer: { periodId } }, include, orderBy: { createdAt: 'asc' } });
    return rows.map(toSubscription);
  }
  async hasSubscriptions(periodOfferId: string) {
    return (await this.db.subscription.count({ where: { periodOfferId } })) > 0;
  }
}
