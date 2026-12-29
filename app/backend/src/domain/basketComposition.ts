import { randomUUID } from 'node:crypto';
import type { CalendarDate } from './calendarDate.js';
import { basketLines, type CatalogueRepository } from './catalogue.js';
import { DomainError, notFound } from './errors.js';
import type { EmailMessage, EmailSender } from './notification.js';
import type { PeriodOffer, PeriodOfferRepository } from './periodOffer.js';
import type { Subscription, SubscriptionRepository } from './subscription.js';
import type { DeliveryDate, SubscriptionPeriod, SubscriptionPeriodRepository } from './subscriptionPeriod.js';
import type { Basket, BasketLine, Quantity, Unit } from './types.js';

// US8: "Como Produtor quero definir a composição de um cabaz. (...) apesar dos coprodutores subscreverem um cabaz que é
// genérico, a sua composição pode alterar em cada entrega." (brief v2, 1.3, US8).
// Names follow the domain model (D4): a Basket has one BasketComposition per DeliveryDate, made of BasketLines
// (a Product with a quantity in the product's unit). Story file: _bmad-output/implementation-artifacts/us8-basket-composition.md
// Provisional assumptions (client questions without an answer yet, see the story file):
// - Q-US8-1: a date without its own composition uses the basket's usual composition from the catalogue (US1);
// - Q-US8-2: the subscribers are told by email when the producer publishes a date's composition (no fixed delay);
// - Q-US8-3: a composition can change after it was published, until the delivery; publishing again tells them again;
//   until then the co-producers keep seeing the list last published (owner decision, 29/12);
// - Q-US8-4: for planning, the producer sees the quantity delivered per product and delivery date;
// - Q-US8-5: the composition does not change the basket's price.

export interface BasketComposition {
  id: string;
  basketId: string;
  deliveryDateId: string;
  lines: BasketLine[] | null; // the producer's lines for this date; null = the catalogue composition applies
  publishedLines: BasketLine[] | null; // what the subscribers were last told; null = never published
  publishedAt: Date | null; // when the subscribers were last told; null = never published
}

// Storage port: PostgreSQL in production, memory in the tests.
export interface BasketCompositionRepository {
  find(basketId: string, deliveryDateId: string): Promise<BasketComposition | undefined>;
  save(c: BasketComposition): Promise<BasketComposition>; // creates, or replaces both lists and publishedAt
  usesProduct(productId: string): Promise<boolean>;
}

// The co-producer's address, to tell them about a published composition (CoProducer → Person.email, task T6).
export interface CoProducerContacts {
  coProducerEmail(coProducerId: string): Promise<string | undefined>;
}

// One line as the screens show it: the product's name next to its quantity.
export interface CompositionLineView {
  productId: string;
  productName: string;
  quantity: Quantity;
}

// The composition of one basket on one delivery date, as it applies (own or the catalogue's).
export interface DateComposition {
  basket: { id: string; name: string };
  deliveryDate: DeliveryDate;
  own: boolean; // false: the date uses the catalogue composition (AC2)
  lines: CompositionLineView[];
  publishedAt: Date | null;
  changedSincePublication: boolean; // changed after it was published (Q-US8-3): publish again to tell them
  delivered: boolean; // AC7: the composition can no longer change
}

export interface PublicationResult {
  composition: DateComposition;
  notifications: { coProducerId: string; coProducerName: string; channel: 'EMAIL'; status: 'SENT' | 'FAILED'; reason?: 'NO_EMAIL_ADDRESS' | 'SEND_ERROR' }[];
}

// AC5, AC10: the quantity of one product on one date, delivered or still to deliver (baskets broken into products, D4).
export interface ProductOnDate {
  deliveryDate: DeliveryDate;
  productId: string;
  productName: string;
  quantity: Quantity;
}

const alreadyDelivered = () =>
  new DomainError(409, 'ALREADY_DELIVERED', 'this delivery date is already delivered: its composition cannot change');
const periodNotOpen = () =>
  new DomainError(409, 'PERIOD_NOT_OPEN', 'compositions are only defined and published in an open period');
const notInOffer = () =>
  new DomainError(404, 'NOT_FOUND', 'Basket not found in this period offer on that delivery date');

// Grams and millilitres are added to kilos and litres, so a product sold in 500 g boxes and counted in kg adds up.
const FACTORS: Partial<Record<Unit, { base: Unit; factor: number }>> = {
  G: { base: 'KG', factor: 0.001 },
  ML: { base: 'L', factor: 0.001 },
};
export function inUnit(q: Quantity, unit: Unit): Quantity | undefined {
  if (q.unit === unit) return q;
  const f = FACTORS[q.unit];
  if (f?.base === unit) return { amount: q.amount * f.factor, unit };
  const g = FACTORS[unit];
  if (g?.base === q.unit) return { amount: q.amount / g.factor, unit };
  return undefined;
}
const sameLines = (a: BasketLine[], b: BasketLine[]) =>
  a.length === b.length &&
  a.every((l, i) => l.productId === b[i].productId && l.quantity.amount === b[i].quantity.amount && l.quantity.unit === b[i].quantity.unit);
const round3 = (n: number) => Math.round(n * 1000) / 1000;

export class BasketCompositionService {
  constructor(
    private readonly compositions: BasketCompositionRepository,
    private readonly offers: Pick<PeriodOfferRepository, 'find'>,
    private readonly periods: Pick<SubscriptionPeriodRepository, 'findPeriod'>,
    private readonly catalogue: Pick<CatalogueRepository, 'findProducer' | 'findBasket' | 'findProduct' | 'findSimpleOffer'>,
    private readonly subscriptions: Pick<SubscriptionRepository, 'listByPeriod'>,
    private readonly contacts: CoProducerContacts,
    private readonly email: EmailSender,
    private readonly today: () => CalendarDate,
  ) {}

  // AC1, AC2: every basket of the period offer on each of its delivery dates, with the composition that applies.
  async list(producerId: string, periodOfferId: string): Promise<{ offer: PeriodOffer; compositions: DateComposition[] }> {
    const { offer, period, subscriptions } = await this.loadOffer(producerId, periodOfferId);
    const compositions: DateComposition[] = [];
    for (const line of offer.lines) {
      if (line.offerKind !== 'composite') continue;
      const basket = await this.catalogue.findBasket(line.offerId);
      if (!basket) continue;
      for (const dateId of line.deliveryDateIds) {
        const date = period.deliveryDates.find((d) => d.id === dateId);
        if (date) compositions.push(await this.view(basket, date, subscriptions));
      }
    }
    return { offer, compositions };
  }

  // AC1, AC6, AC7: the producer defines the composition of one basket on one delivery date (its own products only).
  async define(producerId: string, periodOfferId: string, basketId: string, deliveryDateId: string, input: { lines?: unknown }): Promise<DateComposition> {
    const { basket, date, subscriptions } = await this.loadDate(producerId, periodOfferId, basketId, deliveryDateId);
    if (this.isDelivered(date, subscriptions)) throw alreadyDelivered();
    const lines = await basketLines(this.catalogue, producerId, input.lines, 'lines');
    const current = await this.compositions.find(basketId, deliveryDateId);
    // Q-US8-3 (provisional): a published composition can still change; the producer publishes it again to tell them.
    await this.compositions.save({ ...(current ?? unpublished(basketId, deliveryDateId)), lines });
    return this.view(basket, date, subscriptions);
  }

  // AC9: the producer goes back to the catalogue composition on a date. What was already published stays with the
  // subscribers until the producer publishes again.
  async restore(producerId: string, periodOfferId: string, basketId: string, deliveryDateId: string): Promise<DateComposition> {
    const { basket, date, subscriptions } = await this.loadDate(producerId, periodOfferId, basketId, deliveryDateId);
    if (this.isDelivered(date, subscriptions)) throw alreadyDelivered();
    const current = await this.compositions.find(basketId, deliveryDateId);
    if (current) await this.compositions.save({ ...current, lines: null });
    return this.view(basket, date, subscriptions);
  }

  // AC3: the producer publishes the composition of a date; every co-producer subscribed to that basket on that date
  // gets an email with the list of products. A date without its own composition publishes the catalogue one, which is
  // then kept for that date, so a later change in the catalogue does not change what was announced (or delivered, AC5).
  async publish(producerId: string, periodOfferId: string, basketId: string, deliveryDateId: string): Promise<PublicationResult> {
    const { basket, date, period, subscriptions } = await this.loadDate(producerId, periodOfferId, basketId, deliveryDateId);
    if (this.isDelivered(date, subscriptions)) throw alreadyDelivered();
    const current = await this.compositions.find(basketId, deliveryDateId);
    const lines = current?.lines ?? basket.composition;
    await this.compositions.save({
      ...(current ?? unpublished(basketId, deliveryDateId)),
      lines,
      publishedLines: lines,
      publishedAt: new Date(),
    });
    const composition = await this.view(basket, date, subscriptions);
    const producerName = (await this.catalogue.findProducer(producerId))?.name ?? '';
    const subscribers = new Map<string, { name: string; baskets: number }>();
    for (const s of subscriptions) {
      if (s.periodOfferId !== periodOfferId) continue;
      for (const l of s.lines) {
        if (l.offerKind !== 'composite' || l.offerId !== basketId || l.deliveryDateId !== deliveryDateId || l.subscribedQuantity <= 0) continue;
        const before = subscribers.get(s.coProducer.id)?.baskets ?? 0;
        subscribers.set(s.coProducer.id, { name: s.coProducer.name, baskets: before + l.subscribedQuantity });
      }
    }
    const notifications: PublicationResult['notifications'] = [];
    for (const [coProducerId, { name: coProducerName, baskets }] of [...subscribers].sort((a, b) => a[1].name.localeCompare(b[1].name, 'pt'))) {
      const to = await this.contacts.coProducerEmail(coProducerId);
      const base = { coProducerId, coProducerName, channel: 'EMAIL' as const };
      if (!to) {
        await this.email.unreachable?.('COMPOSITION_PUBLISHED', period.amapId, coProducerName); // T8: stored (AC2, AC6)
        notifications.push({ ...base, status: 'FAILED', reason: 'NO_EMAIL_ADDRESS' });
        continue;
      }
      try {
        await this.email.send(compositionEmail(to, coProducerName, producerName, period, composition, baskets));
        notifications.push({ ...base, status: 'SENT' });
      } catch {
        // as in US2 (FR-35): a failed email is reported, it does not undo the publication
        notifications.push({ ...base, status: 'FAILED', reason: 'SEND_ERROR' });
      }
    }
    return { composition, notifications };
  }

  // AC4, AC8: the co-producer's own subscription: what was published for each basket on each of its delivery dates
  // (never a draft); once a date is delivered, the composition that applied on it.
  async ofSubscription(subscription: Subscription): Promise<DateComposition[]> {
    const period = await this.periods.findPeriod(subscription.periodId);
    if (!period) throw notFound('Subscription period');
    const all = await this.subscriptions.listByPeriod(period.id);
    const result: DateComposition[] = [];
    for (const l of subscription.lines) {
      if (l.offerKind !== 'composite') continue;
      const basket = await this.catalogue.findBasket(l.offerId);
      const date = period.deliveryDates.find((d) => d.id === l.deliveryDateId);
      if (!basket || !date) continue;
      const composition = await this.view(basket, date, all.filter((s) => s.producerId === subscription.producerId));
      if (!composition.delivered) {
        const published = (await this.compositions.find(basket.id, date.id))?.publishedLines ?? [];
        composition.lines = await this.named(published);
        composition.changedSincePublication = false;
      }
      result.push(composition);
    }
    return result.sort((a, b) => a.deliveryDate.date.compareTo(b.deliveryDate.date) || a.basket.name.localeCompare(b.basket.name, 'pt'));
  }

  // AC5: per product, what the producer delivered on each recorded delivery date of the period (US6 delivered
  // quantities).
  async delivered(producerId: string, periodId: string): Promise<{ period: SubscriptionPeriod; products: ProductOnDate[] }> {
    return this.perProduct(producerId, periodId, (line) => line.deliveredQuantity ?? 0);
  }

  // AC10: for planning, per product, what is subscribed on each delivery date still to come.
  async subscribed(producerId: string, periodId: string): Promise<{ period: SubscriptionPeriod; products: ProductOnDate[] }> {
    return this.perProduct(producerId, periodId, (line, date, mine) => (this.isDelivered(date, mine) ? 0 : line.subscribedQuantity));
  }

  // Adds the lines of the farm's subscriptions per date and product: simple offers by their content, baskets by the
  // composition of that date. `count` says how many of each line to add.
  private async perProduct(
    producerId: string,
    periodId: string,
    count: (line: Subscription['lines'][number], date: DeliveryDate, mine: Subscription[]) => number,
  ): Promise<{ period: SubscriptionPeriod; products: ProductOnDate[] }> {
    if (!(await this.catalogue.findProducer(producerId))) throw notFound('Producer');
    const period = await this.periods.findPeriod(periodId);
    if (!period) throw notFound('Subscription period');
    const mine = (await this.subscriptions.listByPeriod(period.id)).filter((s) => s.producerId === producerId);
    const totals = new Map<string, ProductOnDate>();
    const add = async (date: DeliveryDate, productId: string, q: Quantity) => {
      const product = await this.catalogue.findProduct(productId);
      if (!product) return;
      const counted = inUnit(q, product.unit) ?? q; // a unit that cannot be converted gets its own row
      const key = `${date.id}:${productId}:${counted.unit}`;
      const row = totals.get(key);
      if (row) row.quantity = { amount: round3(row.quantity.amount + counted.amount), unit: counted.unit };
      else totals.set(key, { deliveryDate: date, productId, productName: product.name, quantity: { amount: round3(counted.amount), unit: counted.unit } });
    };
    for (const date of period.deliveryDates) {
      for (const s of mine) {
        for (const l of s.lines) {
          if (l.deliveryDateId !== date.id) continue;
          const n = count(l, date, mine);
          if (!n) continue;
          if (l.offerKind === 'simple') {
            const offer = await this.catalogue.findSimpleOffer(l.offerId);
            if (offer) await add(date, offer.productId, { amount: offer.packaging.amount * n, unit: offer.packaging.unit });
          } else {
            for (const bl of await this.linesOf(l.offerId, date.id)) {
              await add(date, bl.productId, { amount: bl.quantity.amount * n, unit: bl.quantity.unit });
            }
          }
        }
      }
    }
    const products = [...totals.values()].sort(
      (a, b) => a.deliveryDate.date.compareTo(b.deliveryDate.date) || a.productName.localeCompare(b.productName, 'pt'),
    );
    return { period, products };
  }

  // When the farm records a delivery (US6), the baskets of that date that still use the catalogue composition keep a
  // copy of it, so a later change in the catalogue does not change what was delivered (AC5, AC7).
  async keepDelivered(producerId: string, periodId: string, deliveryDateId: string): Promise<void> {
    const baskets = new Set<string>();
    for (const s of await this.subscriptions.listByPeriod(periodId)) {
      if (s.producerId !== producerId) continue;
      for (const l of s.lines) if (l.offerKind === 'composite' && l.deliveryDateId === deliveryDateId) baskets.add(l.offerId);
    }
    for (const basketId of baskets) {
      const current = await this.compositions.find(basketId, deliveryDateId);
      if (current?.lines) continue;
      const basket = await this.catalogue.findBasket(basketId);
      if (basket) await this.compositions.save({ ...(current ?? unpublished(basketId, deliveryDateId)), lines: basket.composition });
    }
  }

  // The lines that apply to a basket on a date: its own composition, or the catalogue one (AC2). Also read by US9.
  async linesOf(basketId: string, deliveryDateId: string): Promise<BasketLine[]> {
    const own = await this.compositions.find(basketId, deliveryDateId);
    if (own?.lines) return own.lines;
    return (await this.catalogue.findBasket(basketId))?.composition ?? [];
  }

  // AC7: a date is delivered once it has passed or once the farm recorded that delivery (US6).
  private isDelivered(date: DeliveryDate, producerSubscriptions: Subscription[]): boolean {
    if (date.date.compareTo(this.today()) < 0) return true;
    return producerSubscriptions.some((s) => s.lines.some((l) => l.deliveryDateId === date.id && l.deliveredQuantity !== null));
  }

  private async view(basket: Basket, date: DeliveryDate, producerSubscriptions: Subscription[]): Promise<DateComposition> {
    const own = await this.compositions.find(basket.id, date.id);
    const effective = own?.lines ?? basket.composition;
    const lines = await this.named(effective);
    return {
      basket: { id: basket.id, name: basket.name },
      deliveryDate: date,
      own: !!own?.lines,
      lines,
      publishedAt: own?.publishedAt ?? null,
      changedSincePublication: !!own?.publishedLines && !sameLines(effective, own.publishedLines),
      delivered: this.isDelivered(date, producerSubscriptions),
    };
  }

  private async named(lines: BasketLine[]): Promise<CompositionLineView[]> {
    const result: CompositionLineView[] = [];
    for (const l of lines) {
      result.push({ productId: l.productId, productName: (await this.catalogue.findProduct(l.productId))?.name ?? '', quantity: l.quantity });
    }
    return result;
  }

  // AC6: the offer must be this farm's (404 otherwise, as for any other farm's resource).
  private async loadOffer(producerId: string, periodOfferId: string) {
    const offer = await this.offers.find(periodOfferId);
    if (!offer || offer.producerId !== producerId) throw notFound('Period offer');
    const period = await this.periods.findPeriod(offer.periodId);
    if (!period) throw notFound('Subscription period');
    const subscriptions = (await this.subscriptions.listByPeriod(period.id)).filter((s) => s.producerId === producerId);
    return { offer, period, subscriptions };
  }

  // AC1: the basket must be in the offer on that delivery date.
  private async loadDate(producerId: string, periodOfferId: string, basketId: string, deliveryDateId: string) {
    const loaded = await this.loadOffer(producerId, periodOfferId);
    const line = loaded.offer.lines.find((l) => l.offerKind === 'composite' && l.offerId === basketId);
    const date = loaded.period.deliveryDates.find((d) => d.id === deliveryDateId);
    const basket = await this.catalogue.findBasket(basketId);
    if (!line || !date || !line.deliveryDateIds.includes(date.id) || !basket) throw notInOffer();
    if (loaded.period.status !== 'OPEN') throw periodNotOpen();
    return { ...loaded, basket, date };
  }
}

// Text of the email, in European Portuguese (pilot AMAP Porto, NFR-13), dates as dd/mm/yyyy (NFR-14).
export function compositionEmail(
  to: string,
  coProducerName: string,
  producerName: string,
  period: SubscriptionPeriod,
  c: DateComposition,
  baskets: number,
): EmailMessage {
  const amount = (q: Quantity) => String(q.amount).replace('.', ',');
  const lines = c.lines.map((l) => `- ${l.productName}: ${amount(l.quantity)} ${UNIT_PT[l.quantity.unit]}`).join('\n');
  return {
    to,
    subject: `${producerName}: composição do cabaz "${c.basket.name}" para ${c.deliveryDate.date.toDisplay()}`,
    text: [
      `Olá ${coProducerName},`,
      '',
      `Na entrega de ${c.deliveryDate.date.toDisplay()}, tem ${baskets} ${baskets === 1 ? 'cabaz' : 'cabazes'} "${c.basket.name}" de ${producerName}.`,
      baskets === 1 ? 'O cabaz leva:' : 'Cada um leva:',
      lines,
      '',
      `Período de subscrição de ${period.dates.start.toDisplay()} a ${period.dates.end.toDisplay()}.`,
      'Pode ver a composição de cada entrega nas suas subscrições, na plataforma FAIR-AMAP.',
    ].join('\n'),
    event: 'COMPOSITION_PUBLISHED', // T8: stored with the AMAP (AC2, AC6)
    amapId: period.amapId,
    path: '/coproducer/mine',
  };
}

const UNIT_PT: Record<Unit, string> = { KG: 'kg', G: 'g', L: 'L', ML: 'mL', UNIT: 'un.', DOZEN: 'dúzia(s)', BUNCH: 'molho(s)' };

const unpublished = (basketId: string, deliveryDateId: string): BasketComposition => ({
  id: randomUUID(),
  basketId,
  deliveryDateId,
  lines: null,
  publishedLines: null,
  publishedAt: null,
});

export function dateCompositionToJson(c: DateComposition) {
  return {
    basket: c.basket,
    deliveryDate: { id: c.deliveryDate.id, date: c.deliveryDate.date.toString() },
    own: c.own,
    lines: c.lines,
    publishedAt: c.publishedAt?.toISOString() ?? null,
    changedSincePublication: c.changedSincePublication,
    delivered: c.delivered,
  };
}
