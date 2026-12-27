import { randomUUID } from 'node:crypto';
import type { BasketCompositionService } from './basketComposition.js';
import type { CatalogueRepository } from './catalogue.js';
import { invalid, notFound } from './errors.js';
import type { Subscription, SubscriptionRepository } from './subscription.js';
import type { SubscriptionPeriodRepository } from './subscriptionPeriod.js';

// US9: "Como coprodutor quero poder definir quais os produtos que prefiro não receber num determinado tipo de cabaz e
// os quais os produtos que podem ser usados como substituição." (brief v2, 1.3, US9).
// Names follow the TP1 glossary: an Exclusion is a product a co-producer does not want to receive; a substitute is a
// product that may be given instead (the Substitution actually made, FR-19, is not recorded yet).
// Story file: _bmad-output/implementation-artifacts/us9-preferences-substitutions.md
// Provisional assumptions (client questions without an answer yet, see the story file):
// - Q-US9-1: an exclusion is per co-producer and basket, valid for every delivery until changed;
// - Q-US9-2: it is a preference: the producer sees it and decides, nothing is enforced;
// - Q-US9-3: the excluded product and its substitutes are products of the basket's farm;
// - Q-US9-4: no reason (allergy, dislike) is stored, so no health data is kept (NFR-06);
// - Q-US9-5: a substitution does not change the basket's price (nothing here touches prices).
// Q-US9-6 ("until the composition of that date is published") is NOT built: an exclusion is not per date (Q-US9-1),
// so a change applies at once to every date not delivered yet. Open decision in the story file.

export interface Exclusion {
  id: string;
  coProducerId: string;
  basketId: string;
  productId: string; // the product the co-producer prefers not to receive in that basket
  substituteProductIds: string[]; // products of the same farm that may be given instead (may be empty)
}

// Storage port: PostgreSQL in production, memory in the tests.
export interface ExclusionRepository {
  listFor(coProducerId: string, basketId: string): Promise<Exclusion[]>;
  listByBasket(basketId: string): Promise<Exclusion[]>;
  // Replaces every exclusion of the co-producer in that basket (an empty list removes them all).
  replace(coProducerId: string, basketId: string, exclusions: Exclusion[]): Promise<void>;
}

export interface ProductRef {
  id: string;
  name: string;
}

// What the co-producer sees and sets for one basket of their subscription (AC1, AC2, AC6).
export interface BasketExclusions {
  basket: { id: string; name: string };
  products: ProductRef[]; // the farm's products, to choose from (Q-US9-3)
  exclusions: { product: ProductRef; substitutes: ProductRef[] }[];
}

// AC3: the subscribers of one basket on one date who prefer not to receive a product of that date's composition.
export interface ExcludedInComposition {
  product: ProductRef;
  coProducers: { id: string; name: string; substitutes: ProductRef[] }[];
}

// AC4: how many subscribers of a basket prefer not to receive each product.
export interface ExclusionCount {
  product: ProductRef;
  coProducers: number;
}

const byName = (a: ProductRef, b: ProductRef) => a.name.localeCompare(b.name, 'pt');

export class ExclusionService {
  constructor(
    private readonly exclusions: ExclusionRepository,
    private readonly catalogue: Pick<CatalogueRepository, 'findBasket' | 'findProduct' | 'listProducts'>,
    private readonly compositions: Pick<BasketCompositionService, 'list' | 'linesOf'>,
    private readonly periods: Pick<SubscriptionPeriodRepository, 'findPeriod'>,
    private readonly subscriptions: Pick<SubscriptionRepository, 'listByPeriod'>,
  ) {}

  // AC1, AC2: every basket of the co-producer's own subscription, with the farm's products and their exclusions.
  async ofSubscription(subscription: Subscription): Promise<BasketExclusions[]> {
    const result: BasketExclusions[] = [];
    for (const basketId of new Set(subscription.lines.filter((l) => l.offerKind === 'composite').map((l) => l.offerId))) {
      if (await this.catalogue.findBasket(basketId)) result.push(await this.view(subscription, basketId)); // a basket gone from the catalogue is skipped
    }
    return result.sort((a, b) => a.basket.name.localeCompare(b.basket.name, 'pt'));
  }

  // AC1, AC2, AC6: the co-producer sets (replaces) their exclusions for one basket of their subscription.
  // Body: { exclusions: [{ productId, substituteProductIds: [] }] }; an empty list removes them all.
  async define(subscription: Subscription, basketId: string, input: { exclusions?: unknown }): Promise<BasketExclusions> {
    const basket = await this.requireSubscribedBasket(subscription, basketId);
    const raw = input.exclusions;
    if (!Array.isArray(raw)) throw invalid('INVALID_FIELD', 'exclusions must be a list');
    // Q-US9-3 (provisional): only products of the basket's farm.
    const farmProduct = async (id: unknown, where: string): Promise<string> => {
      const product = typeof id === 'string' ? await this.catalogue.findProduct(id) : undefined;
      if (!product || product.producerId !== basket.producerId) throw invalid('UNKNOWN_PRODUCT', `${where} is not a product of this farm`);
      return product.id;
    };
    const parsed: Exclusion[] = [];
    for (const [i, item] of raw.entries()) {
      const where = `exclusions[${i}]`;
      const { productId, substituteProductIds = [] } = (item ?? {}) as Record<string, unknown>;
      const id = await farmProduct(productId, `${where}.productId`);
      if (parsed.some((e) => e.productId === id)) throw invalid('DUPLICATE_PRODUCT', `${where} repeats a product`);
      if (!Array.isArray(substituteProductIds)) throw invalid('INVALID_FIELD', `${where}.substituteProductIds must be a list`);
      const substitutes: string[] = [];
      for (const [j, s] of substituteProductIds.entries()) {
        const sid = await farmProduct(s, `${where}.substituteProductIds[${j}]`);
        if (sid === id) throw invalid('INVALID_SUBSTITUTE', `${where}: a product cannot be its own substitute`);
        if (substitutes.includes(sid)) throw invalid('DUPLICATE_PRODUCT', `${where} repeats a substitute`);
        substitutes.push(sid);
      }
      parsed.push({ id: randomUUID(), coProducerId: subscription.coProducer.id, basketId, productId: id, substituteProductIds: substitutes });
    }
    // A product the co-producer does not want cannot be one of their substitutes.
    const excluded = new Set(parsed.map((e) => e.productId));
    if (parsed.some((e) => e.substituteProductIds.some((s) => excluded.has(s)))) {
      throw invalid('INVALID_SUBSTITUTE', 'a product marked as not wanted cannot be a substitute');
    }
    await this.exclusions.replace(subscription.coProducer.id, basketId, parsed);
    return this.view(subscription, basketId);
  }

  // AC6: removes every exclusion of the co-producer in one basket of their subscription.
  async clear(subscription: Subscription, basketId: string): Promise<void> {
    await this.requireSubscribedBasket(subscription, basketId);
    await this.exclusions.replace(subscription.coProducer.id, basketId, []);
  }

  // AC3, AC4: for the producer (US8 screen): per basket of its period offer, how many subscribers exclude each product
  // (AC4), and on each date the subscribers who exclude a product of that date's composition, with their substitutes.
  async ofPeriodOffer(producerId: string, periodOfferId: string) {
    const { offer, compositions } = await this.compositions.list(producerId, periodOfferId);
    const subscriptions = (await this.subscriptions.listByPeriod(offer.periodId)).filter((s) => s.periodOfferId === offer.id);
    const baskets = new Map<string, { basket: { id: string; name: string }; counts: ExclusionCount[]; dates: { deliveryDateId: string; excluded: ExcludedInComposition[]; subscribersExclusions: ExcludedInComposition[] }[] }>();
    for (const c of compositions) {
      let entry = baskets.get(c.basket.id);
      if (!entry) {
        // AC4: the co-producers subscribed to this basket in this offer, on any date.
        const subscribers = new Set(subscriptions.filter((s) => s.lines.some((l) => l.offerKind === 'composite' && l.offerId === c.basket.id && l.subscribedQuantity > 0)).map((s) => s.coProducer.id));
        const counts = new Map<string, number>();
        for (const e of await this.exclusions.listByBasket(c.basket.id)) {
          if (subscribers.has(e.coProducerId)) counts.set(e.productId, (counts.get(e.productId) ?? 0) + 1);
        }
        const list: ExclusionCount[] = [];
        for (const [productId, n] of counts) {
          const product = await this.ref(productId);
          if (product) list.push({ product, coProducers: n });
        }
        entry = { basket: c.basket, counts: list.sort((a, b) => b.coProducers - a.coProducers || byName(a.product, b.product)), dates: [] };
        baskets.set(c.basket.id, entry);
      }
      const onDate = subscriptions
        .filter((s) => s.lines.some((l) => l.offerKind === 'composite' && l.offerId === c.basket.id && l.deliveryDateId === c.deliveryDate.id && l.subscribedQuantity > 0))
        .map((s) => s.coProducer);
      entry.dates.push({
        deliveryDateId: c.deliveryDate.id,
        excluded: await this.excludedIn(c.basket.id, c.lines.map((l) => l.productId), onDate),
        // every exclusion of that date's subscribers, so the window that changes the composition warns while typing (AC3)
        subscribersExclusions: await this.excludedIn(c.basket.id, undefined, onDate),
      });
    }
    return { periodOfferId: offer.id, baskets: [...baskets.values()] };
  }

  // AC3: for the producer when delivering (US6): per co-producer and basket of that date, the products of that date's
  // composition they prefer not to receive, with their substitutes.
  async ofDelivery(producerId: string, periodId: string, deliveryDateId: string) {
    const period = await this.periods.findPeriod(periodId);
    if (!period || !period.deliveryDates.some((d) => d.id === deliveryDateId)) throw notFound('Delivery date');
    const mine = (await this.subscriptions.listByPeriod(periodId)).filter((s) => s.producerId === producerId);
    const lines: { subscriptionId: string; coProducer: { id: string; name: string }; basketId: string; excluded: { product: ProductRef; substitutes: ProductRef[] }[] }[] = [];
    const linesOf = new Map<string, string[]>();
    for (const s of mine) {
      for (const l of s.lines) {
        if (l.offerKind !== 'composite' || l.deliveryDateId !== deliveryDateId || l.subscribedQuantity <= 0) continue;
        if (!linesOf.has(l.offerId)) linesOf.set(l.offerId, (await this.compositions.linesOf(l.offerId, deliveryDateId)).map((x) => x.productId));
        const found = await this.excludedIn(l.offerId, linesOf.get(l.offerId) ?? [], [s.coProducer]);
        if (found.length === 0) continue;
        lines.push({
          subscriptionId: s.id,
          coProducer: s.coProducer,
          basketId: l.offerId,
          excluded: found.map((f) => ({ product: f.product, substitutes: f.coProducers[0].substitutes })),
        });
      }
    }
    lines.sort((a, b) => a.coProducer.name.localeCompare(b.coProducer.name, 'pt')); // as the delivery lines (US6)
    return { periodId, deliveryDateId, lines };
  }

  // The given co-producers' exclusions of the products in a composition (AC3); productIds undefined = any product.
  private async excludedIn(basketId: string, productIds: string[] | undefined, coProducers: { id: string; name: string }[]): Promise<ExcludedInComposition[]> {
    const names = new Map(coProducers.map((c) => [c.id, c.name]));
    const result = new Map<string, ExcludedInComposition>();
    for (const e of await this.exclusions.listByBasket(basketId)) {
      const name = names.get(e.coProducerId);
      if (name === undefined || (productIds && !productIds.includes(e.productId))) continue;
      const product = await this.ref(e.productId);
      if (!product) continue;
      const row = result.get(e.productId) ?? { product, coProducers: [] };
      row.coProducers.push({ id: e.coProducerId, name, substitutes: await this.refs(e.substituteProductIds) });
      result.set(e.productId, row);
    }
    for (const row of result.values()) row.coProducers.sort((a, b) => a.name.localeCompare(b.name, 'pt'));
    return [...result.values()].sort((a, b) => byName(a.product, b.product));
  }

  private async view(subscription: Subscription, basketId: string): Promise<BasketExclusions> {
    const basket = await this.requireSubscribedBasket(subscription, basketId);
    const products = (await this.catalogue.listProducts(basket.producerId)).map((p) => ({ id: p.id, name: p.name })).sort(byName);
    const exclusions: BasketExclusions['exclusions'] = [];
    for (const e of await this.exclusions.listFor(subscription.coProducer.id, basketId)) {
      const product = await this.ref(e.productId);
      if (product) exclusions.push({ product, substitutes: await this.refs(e.substituteProductIds) });
    }
    return { basket: { id: basket.id, name: basket.name }, products, exclusions };
  }

  // AC1: only a basket of this subscription (404 otherwise, as for any other resource that is not theirs).
  private async requireSubscribedBasket(subscription: Subscription, basketId: string) {
    const basket = subscription.lines.some((l) => l.offerKind === 'composite' && l.offerId === basketId)
      ? await this.catalogue.findBasket(basketId)
      : undefined;
    if (!basket) throw notFound('Basket in this subscription');
    return basket;
  }

  private async ref(productId: string): Promise<ProductRef | undefined> {
    const p = await this.catalogue.findProduct(productId);
    return p && { id: p.id, name: p.name };
  }

  private async refs(productIds: string[]): Promise<ProductRef[]> {
    const result: ProductRef[] = [];
    for (const id of productIds) {
      const r = await this.ref(id);
      if (r) result.push(r);
    }
    return result;
  }
}
