import type { CatalogueRepository } from './catalogue.js';
import { invalid, notFound } from './errors.js';
import type { AMAP, SubscriptionPeriodRepository } from './subscriptionPeriod.js';
import type { Producer } from './types.js';

// Proposal P6 (US2 step 5b, decided by Bruno on 09/12): the domain model association Producer "supplies" AMAP.
// A producer can supply several AMAPs and an AMAP has several producers (many-to-many, NFR-24).
// `active` belongs to the link, not to the producer: a farm can stop supplying one AMAP and go on with another.
// Only active suppliers are told when a period opens (SRS use case FR-35) and can offer in its periods (US3).
export interface Supply {
  producerId: string;
  amapId: string;
  active: boolean;
}

// Storage port: PostgreSQL in production, memory in the tests.
export interface SupplyRepository {
  find(producerId: string, amapId: string): Promise<Supply | undefined>;
  // Creates the link or changes its `active` flag; says whether it was new.
  save(supply: Supply): Promise<{ supply: Supply; created: boolean }>;
  listByAmap(amapId: string): Promise<Supply[]>;
  listByProducer(producerId: string): Promise<Supply[]>;
}

export interface SupplyInput {
  active?: unknown;
}

// What the API shows: the producer or the AMAP at the other end of the link, with the link's status.
export interface AmapSupplier {
  producer: Producer;
  active: boolean;
}
export interface SuppliedAmap {
  amap: AMAP;
  active: boolean;
}

export class SupplyService {
  constructor(
    private readonly supplies: SupplyRepository,
    private readonly catalogue: CatalogueRepository,
    private readonly periods: SubscriptionPeriodRepository,
  ) {}

  // Links a producer to an AMAP, or changes whether it is active there. `active` defaults to true.
  // AMAPs and producers are created without login until T6 (João), so anyone can call this for now.
  async setSupply(amapId: string, producerId: string, input: SupplyInput): Promise<{ supply: Supply; created: boolean }> {
    await this.requireAmap(amapId);
    await this.requireProducer(producerId);
    if (input.active !== undefined && typeof input.active !== 'boolean') {
      throw invalid('INVALID_ACTIVE', 'active must be true or false');
    }
    return this.supplies.save({ producerId, amapId, active: input.active ?? true });
  }

  // The producers of one AMAP, active and inactive, by name.
  async suppliersOf(amapId: string): Promise<AmapSupplier[]> {
    await this.requireAmap(amapId);
    const result: AmapSupplier[] = [];
    for (const s of await this.supplies.listByAmap(amapId)) {
      const producer = await this.catalogue.findProducer(s.producerId);
      if (producer) result.push({ producer, active: s.active });
    }
    return result.sort((a, b) => a.producer.name.localeCompare(b.producer.name));
  }

  // The AMAPs one producer supplies, by name (the offer screen shows only their periods).
  async amapsOf(producerId: string): Promise<SuppliedAmap[]> {
    await this.requireProducer(producerId);
    const result: SuppliedAmap[] = [];
    for (const s of await this.supplies.listByProducer(producerId)) {
      const amap = await this.periods.findAmap(s.amapId);
      if (amap) result.push({ amap, active: s.active });
    }
    return result.sort((a, b) => a.amap.name.localeCompare(b.amap.name));
  }

  private async requireAmap(id: string): Promise<AMAP> {
    const amap = await this.periods.findAmap(id);
    if (!amap) throw notFound('AMAP');
    return amap;
  }

  private async requireProducer(id: string): Promise<Producer> {
    const producer = await this.catalogue.findProducer(id);
    if (!producer) throw notFound('Producer');
    return producer;
  }
}
