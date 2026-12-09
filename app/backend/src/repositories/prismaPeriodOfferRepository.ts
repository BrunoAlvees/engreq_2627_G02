import { Prisma, type PrismaClient } from '@prisma/client';
import {
  offerAlreadyExists,
  type OfferKind,
  type PaymentOption,
  type PeriodOffer,
  type PeriodOfferLine,
  type PeriodOfferRepository,
} from '../domain/periodOffer.js';

// PostgreSQL storage (Prisma). Same contract as the in-memory repository used in the tests.
// Lines and payment options come back in the order they were sent (`position`); their ids are random.
const include = {
  lines: { include: { dates: { include: { deliveryDate: true } } }, orderBy: { position: 'asc' } },
  paymentOptions: { orderBy: { position: 'asc' } },
} as const;

type Row = Prisma.PeriodOfferGetPayload<{ include: typeof include }>;

const toOffer = (r: Row): PeriodOffer => ({
  id: r.id,
  producerId: r.producerId,
  periodId: r.periodId,
  lines: r.lines.map(
    (l): PeriodOfferLine => ({
      offerKind: (l.simpleOfferId ? 'simple' : 'composite') as OfferKind,
      offerId: (l.simpleOfferId ?? l.basketId) as string,
      // ordered by the date itself, not by the id
      deliveryDateIds: [...l.dates].sort((a, b) => a.deliveryDate.date.getTime() - b.deliveryDate.date.getTime()).map((d) => d.deliveryDateId),
    }),
  ),
  paymentOptions: r.paymentOptions.map((p): PaymentOption => ({ id: p.id, schedule: p.schedule, instalments: p.instalments })),
});

// Lines and options are written with the offer. The line's own id is generated here (it is never shown).
const linesData = (lines: PeriodOfferLine[]) =>
  lines.map((l, position) => ({
    id: globalThis.crypto.randomUUID(),
    position,
    simpleOfferId: l.offerKind === 'simple' ? l.offerId : null,
    basketId: l.offerKind === 'composite' ? l.offerId : null,
    dates: { create: l.deliveryDateIds.map((deliveryDateId) => ({ deliveryDateId })) },
  }));
const optionsData = (options: PaymentOption[]) => options.map((o, position) => ({ ...o, position }));

export class PrismaPeriodOfferRepository implements PeriodOfferRepository {
  constructor(private readonly db: PrismaClient) {}

  async add(offer: PeriodOffer) {
    try {
      const row = await this.db.periodOffer.create({
        data: {
          id: offer.id,
          producerId: offer.producerId,
          periodId: offer.periodId,
          lines: { create: linesData(offer.lines) },
          paymentOptions: { create: optionsData(offer.paymentOptions) },
        },
        include,
      });
      return toOffer(row);
    } catch (err) {
      // two requests creating the same offer at once: the unique (producer, period) decides (AC4)
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw offerAlreadyExists();
      throw err;
    }
  }

  async update(offer: PeriodOffer) {
    // the lines and the payment options are replaced as a whole, in one transaction
    const [, , , row] = await this.db.$transaction([
      this.db.periodOfferLine.deleteMany({ where: { periodOfferId: offer.id } }),
      this.db.paymentOption.deleteMany({ where: { periodOfferId: offer.id } }),
      this.db.periodOffer.update({
        where: { id: offer.id },
        data: {
          lines: { create: linesData(offer.lines) },
          paymentOptions: { create: optionsData(offer.paymentOptions) },
        },
      }),
      this.db.periodOffer.findUniqueOrThrow({ where: { id: offer.id }, include }),
    ]);
    return toOffer(row);
  }

  async find(id: string) {
    const row = await this.db.periodOffer.findUnique({ where: { id }, include });
    return row ? toOffer(row) : undefined;
  }

  async findByProducerAndPeriod(producerId: string, periodId: string) {
    const row = await this.db.periodOffer.findUnique({ where: { producerId_periodId: { producerId, periodId } }, include });
    return row ? toOffer(row) : undefined;
  }

  async list(producerId: string, periodId?: string) {
    const rows = await this.db.periodOffer.findMany({
      where: { producerId, ...(periodId === undefined ? {} : { periodId }) },
      include,
      orderBy: { id: 'asc' },
    });
    return rows.map(toOffer);
  }
}
