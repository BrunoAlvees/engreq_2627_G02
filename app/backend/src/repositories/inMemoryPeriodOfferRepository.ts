import { offerAlreadyExists, type PeriodOffer, type PeriodOfferRepository } from '../domain/periodOffer.js';

// In-memory storage used by the automated tests (no database needed).
export class InMemoryPeriodOfferRepository implements PeriodOfferRepository {
  private offers: PeriodOffer[] = [];

  async add(offer: PeriodOffer) {
    if (this.offers.some((o) => o.producerId === offer.producerId && o.periodId === offer.periodId)) {
      throw offerAlreadyExists();
    }
    this.offers.push(structuredClone(offer));
    return offer;
  }
  async update(offer: PeriodOffer) {
    this.offers = this.offers.map((o) => (o.id === offer.id ? structuredClone(offer) : o));
    return offer;
  }
  async find(id: string) {
    const offer = this.offers.find((o) => o.id === id);
    return offer && structuredClone(offer);
  }
  async findByProducerAndPeriod(producerId: string, periodId: string) {
    const offer = this.offers.find((o) => o.producerId === producerId && o.periodId === periodId);
    return offer && structuredClone(offer);
  }
  async list(producerId: string, periodId?: string) {
    return this.offers
      .filter((o) => o.producerId === producerId && (periodId === undefined || o.periodId === periodId))
      .map((o) => structuredClone(o));
  }
}
