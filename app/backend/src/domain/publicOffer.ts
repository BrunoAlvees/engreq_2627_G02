import type { CalendarDate } from './calendarDate.js';
import { notFound } from './errors.js';
import type { OfferKind } from './periodOffer.js';
import { parseRegion, type Region } from './region.js';
import type { SubscriptionService } from './subscription.js';
import type { AMAP, SubscriptionPeriod, SubscriptionPeriodRepository } from './subscriptionPeriod.js';
import type { SupplyService } from './supply.js';
import type { Money, Quantity } from './types.js';

// US10: "Como visitante quero poder ver a oferta dos produtores nas AMAP activas na minha região."
// What a visitor (no sign-in) can read. Only these shapes leave the server on the public routes, so AC4 holds by
// construction: no person (co-producer, manager, farm member), no subscription, payment, account or contact data.
// Provisional assumptions (questions to the client without an answer yet, see the story file):
// - Q-US10-2: an AMAP is active when it has an OPEN subscription period that has not ended yet (a DRAFT period does
//   not count, AC6);
// - Q-US10-3: public are the producers, their products and baskets with photo and reference price, and the delivery
//   dates of the open period (not the payment options);
// - Q-US10-4: AMAPs and farms agree to be listed (the FAIR administrator creates them for that purpose).

export interface PublicPeriod {
  start: string; // YYYY-MM-DD
  end: string;
  subscriptionDeadline: string | null;
  // false once the subscription deadline has passed (D17): the AMAP is still active and a visitor can still ask to
  // join, but the page no longer says they can subscribe to this period (code review)
  subscriptionsOpen: boolean;
  deliveryDates: string[]; // YYYY-MM-DD, ordered
}
export interface PublicAmap {
  id: string;
  name: string;
  region: Region | null;
  period: PublicPeriod; // the open period that makes it active
  producers: { id: string; name: string }[];
}
export interface PublicItem {
  offerKind: OfferKind;
  offerId: string;
  name: string;
  description: string;
  photoUrl: string;
  packaging: Quantity | null; // a simple offer's content (e.g. 2 kg); null for a basket
  referencePrice: Money;
  deliveryDates: string[]; // the delivery dates of the open period on which it is delivered
}
export interface PublicProducer {
  id: string;
  name: string;
  photoUrl: string | null;
  items: PublicItem[]; // empty when the farm supplies the AMAP but made no offer in this period yet
}
export type PublicAmapOffer = Omit<PublicAmap, 'producers'> & { producers: PublicProducer[] };

export class PublicOfferService {
  constructor(
    private readonly periods: SubscriptionPeriodRepository,
    private readonly supplies: SupplyService,
    private readonly subscriptions: SubscriptionService, // its list of offers of a period (US4 AC1) is reused
    private readonly today: () => CalendarDate,
  ) {}

  // AC1, AC2, AC6: the active AMAPs, by name; only those of one region when `region` is given.
  async activeAmaps(region?: unknown): Promise<PublicAmap[]> {
    const wanted = region === undefined || region === '' ? undefined : parseRegion(region);
    const result: PublicAmap[] = [];
    for (const amap of await this.periods.listAmaps()) {
      if (wanted && amap.region !== wanted) continue;
      const period = await this.openPeriod(amap.id);
      if (!period) continue;
      // the list needs only the farms' names, not their offers (code review: lighter public route)
      const producers = (await this.suppliersOf(amap.id)).map((p) => ({ id: p.id, name: p.name }));
      result.push({ ...this.header(amap, period), producers });
    }
    return result;
  }

  // AC3: one active AMAP with its producers and what each offers in the open period. An AMAP that is not active is
  // not public (AC6): 404, the same as an unknown one.
  async amapOffer(amapId: string): Promise<PublicAmapOffer> {
    const amap = await this.periods.findAmap(amapId);
    const period = amap && (await this.openPeriod(amap.id));
    if (!amap || !period) throw notFound('AMAP');
    return this.describe(amap, period);
  }

  // The open period that has not ended yet (provisional, Q-US10-2: an OPEN period whose end has passed does not make the
  // AMAP active); the earliest if there are two (the current one and the next).
  private async openPeriod(amapId: string): Promise<SubscriptionPeriod | undefined> {
    const today = this.today();
    return (await this.periods.listPeriods(amapId)).find((p) => p.status === 'OPEN' && p.dates.end.compareTo(today) >= 0);
  }

  private async suppliersOf(amapId: string) {
    return (await this.supplies.suppliersOf(amapId)).filter((s) => s.active).map((s) => s.producer);
  }

  private header(amap: AMAP, period: SubscriptionPeriod): Omit<PublicAmap, 'producers'> {
    const deadline = period.subscriptionDeadline;
    return {
      id: amap.id,
      name: amap.name,
      region: amap.region ?? null,
      period: {
        start: period.dates.start.toString(),
        end: period.dates.end.toString(),
        subscriptionDeadline: deadline?.toString() ?? null,
        subscriptionsOpen: !deadline || deadline.compareTo(this.today()) >= 0,
        deliveryDates: period.deliveryDates.map((d) => d.date.toString()),
      },
    };
  }

  private async describe(amap: AMAP, period: SubscriptionPeriod): Promise<PublicAmapOffer> {
    const dateOf = new Map(period.deliveryDates.map((d) => [d.id, d.date.toString()]));
    const { offers } = await this.subscriptions.listOffers(period.id);
    return {
      ...this.header(amap, period),
      producers: (await this.suppliersOf(amap.id)).map((producer) => ({
        id: producer.id,
        name: producer.name,
        photoUrl: producer.photoUrl ?? null,
        items: (offers.find((o) => o.producer.id === producer.id)?.items ?? []).map((i) => ({
          offerKind: i.offerKind,
          offerId: i.offerId,
          name: i.name,
          description: i.description,
          photoUrl: i.photoUrl,
          packaging: i.packaging,
          referencePrice: i.referencePrice,
          deliveryDates: i.deliveryDateIds.map((id) => dateOf.get(id) ?? '').filter((d) => d !== ''),
        })),
      })),
    };
  }
}
