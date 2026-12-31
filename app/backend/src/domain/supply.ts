import type { CatalogueRepository } from './catalogue.js';
import { invalid, notFound } from './errors.js';
import { parseReason } from './rejection.js';
import type { AMAP, SubscriptionPeriodRepository } from './subscriptionPeriod.js';
import { DomainError, type Producer } from './types.js';

// Proposal P6 (US2 step 5b, decided by Bruno on 09/12): the domain model association Producer "supplies" AMAP.
// A producer can supply several AMAPs and an AMAP has several producers (many-to-many, NFR-24).
// The status belongs to the link, not to the producer: a farm can stop supplying one AMAP and go on with another.
// Only active suppliers are told when a period opens (SRS use case FR-35) and can offer in its periods (US3).
//
// Task T7 (FR-08, AC13, AC14; Q-T7-8 provisional): either side starts the link and the other accepts it.
// - the farm applies (APPLIED), saying what it produces and how (Q-T7-9 provisional: a short text, no documents);
//   a manager of the AMAP approves (ACTIVE) or rejects it;
// - a manager invites the farm (INVITED); the farm accepts (ACTIVE) or declines.
// Only then is the farm an active supplier. A rejected application is kept (REJECTED) with the reason and the date
// (T7 review); the farm can apply or be invited again. A withdrawn application or a declined (or withdrawn)
// invitation removes the link. Domain model proposal (Bruno owns the model).
export const SUPPLY_STATUSES = ['APPLIED', 'INVITED', 'ACTIVE', 'INACTIVE', 'REJECTED'] as const;
export type SupplyStatus = (typeof SUPPLY_STATUSES)[number];

export interface Supply {
  producerId: string;
  amapId: string;
  status: SupplyStatus;
  application: string | null; // the farm's text when it applied
  rejectionReason?: string | null;
  rejectedAt?: Date | null;
}

// Storage port: PostgreSQL in production, memory in the tests.
export interface SupplyRepository {
  find(producerId: string, amapId: string): Promise<Supply | undefined>;
  // Creates the link (expected undefined) or changes it only if its status is still `expected`; undefined when someone
  // changed it first (code review: no last-write-wins between the two sides).
  save(supply: Supply, expected: SupplyStatus | undefined): Promise<{ supply: Supply; created: boolean } | undefined>;
  // Deletes the link only while it is an application or an invitation; false when it was not (any more).
  deletePending(producerId: string, amapId: string): Promise<boolean>;
  listByAmap(amapId: string): Promise<Supply[]>;
  listByProducer(producerId: string): Promise<Supply[]>;
}

export interface SupplyInput {
  status?: unknown;
  reason?: unknown; // why the AMAP rejects
  application?: unknown;
}

// What the API shows: the link with `active` (status ACTIVE) for the screens of US2 and US3, and the producer or the
// AMAP at the other end of it.
export type SupplyView = Supply & { active: boolean };
export interface AmapSupplier {
  producer: Producer;
  peopleWithAccount: number; // they also get the farm's emails
  status: SupplyStatus;
  active: boolean;
  application: string | null;
  rejectionReason: string | null;
  rejectedAt: Date | null;
}
export interface SuppliedAmap {
  amap: AMAP;
  status: SupplyStatus;
  active: boolean;
  application: string | null;
  rejectionReason: string | null;
  rejectedAt: Date | null;
}

export const isActiveSupply = (s: Supply | undefined) => s?.status === 'ACTIVE';
const MAX_APPLICATION = 1000;

// Which side may change a link to which status: [from (undefined = no link yet), to].
// The AMAP's managers: invite a farm, approve its application, and (P6) make an accepted farm inactive or active again.
// The farm: apply, and accept an invitation.
const AMAP_CHANGES: [SupplyStatus | undefined, SupplyStatus][] = [
  [undefined, 'INVITED'],
  ['APPLIED', 'ACTIVE'],
  ['APPLIED', 'REJECTED'],
  ['REJECTED', 'INVITED'],
  ['ACTIVE', 'INACTIVE'],
  ['INACTIVE', 'ACTIVE'],
];
// APPLIED → APPLIED: the farm corrects the text of an application not answered yet.
const FARM_CHANGES: [SupplyStatus | undefined, SupplyStatus][] = [
  [undefined, 'APPLIED'],
  ['APPLIED', 'APPLIED'],
  ['REJECTED', 'APPLIED'],
  ['INVITED', 'ACTIVE'],
];

export class SupplyService {
  constructor(
    private readonly supplies: SupplyRepository,
    private readonly catalogue: CatalogueRepository,
    private readonly periods: SubscriptionPeriodRepository,
    private readonly countPeople?: (producerId: string) => Promise<number>,
  ) {}

  // The AMAP's side (PUT /amaps/:amapId/producers/:producerId, its AMAP Managers): invite (AC14), approve an
  // application (AC13), make inactive or active again (P6).
  async changeByAmap(amapId: string, producerId: string, input: SupplyInput) {
    return this.change(amapId, producerId, input, AMAP_CHANGES);
  }

  // The farm's side (PUT /producers/:producerId/amaps/:amapId, its people with MEMBERS): apply with a text (AC13),
  // accept an invitation (AC14).
  async changeByFarm(producerId: string, amapId: string, input: SupplyInput) {
    return this.change(amapId, producerId, input, FARM_CHANGES);
  }

  // Either side: reject an application or withdraw an invitation (the AMAP), decline an invitation or withdraw an
  // application (the farm). A farm already accepted is made inactive instead (its offers and subscriptions stay).
  async removePending(amapId: string, producerId: string): Promise<void> {
    await this.requireAmap(amapId);
    await this.requireProducer(producerId);
    if (!(await this.supplies.find(producerId, amapId))) throw notFound('Supply');
    if (!(await this.supplies.deletePending(producerId, amapId))) {
      throw new DomainError(409, 'SUPPLY_NOT_PENDING', 'only an application or an invitation can be removed; make the farm inactive instead');
    }
  }

  // The producers of one AMAP, with the status of each link, by name.
  async suppliersOf(amapId: string): Promise<AmapSupplier[]> {
    await this.requireAmap(amapId);
    const result: AmapSupplier[] = [];
    for (const s of await this.supplies.listByAmap(amapId)) {
      const producer = await this.catalogue.findProducer(s.producerId);
      if (!producer) continue;
      const peopleWithAccount = (await this.countPeople?.(producer.id)) ?? 0;
      result.push({ producer, status: s.status, active: isActiveSupply(s), application: s.application, peopleWithAccount, ...rejection(s) });
    }
    return result.sort((a, b) => a.producer.name.localeCompare(b.producer.name));
  }

  // The AMAPs one producer is linked to, by name (the offer screen shows only the periods of the active ones).
  async amapsOf(producerId: string): Promise<SuppliedAmap[]> {
    await this.requireProducer(producerId);
    const result: SuppliedAmap[] = [];
    for (const s of await this.supplies.listByProducer(producerId)) {
      const amap = await this.periods.findAmap(s.amapId);
      if (amap) result.push({ amap, status: s.status, active: isActiveSupply(s), application: s.application, ...rejection(s) });
    }
    return result.sort((a, b) => a.amap.name.localeCompare(b.amap.name));
  }

  private async change(
    amapId: string,
    producerId: string,
    input: SupplyInput,
    allowed: [SupplyStatus | undefined, SupplyStatus][],
  ): Promise<{ supply: SupplyView; created: boolean }> {
    await this.requireAmap(amapId);
    await this.requireProducer(producerId);
    const status = input.status as SupplyStatus;
    if (!SUPPLY_STATUSES.includes(status)) throw invalid('INVALID_STATUS', `status must be one of ${SUPPLY_STATUSES.join(', ')}`);
    const current = await this.supplies.find(producerId, amapId);
    const changeNotAllowed = () =>
      new DomainError(409, 'INVALID_SUPPLY_CHANGE', `cannot change this link from ${current?.status ?? 'none'} to ${status}`);
    const isAllowed = allowed.some(([from, to]) => from === current?.status && to === status);
    if (current?.status === status && !isAllowed) return { supply: view(current), created: false }; // nothing to change
    if (!isAllowed) throw changeNotAllowed();
    let application = current?.application ?? null;
    if (status === 'APPLIED') {
      const text = typeof input.application === 'string' ? input.application.trim() : '';
      if (!text || text.length > MAX_APPLICATION) {
        throw invalid('INVALID_APPLICATION', `application must say what the farm produces and how, in at most ${MAX_APPLICATION} characters`);
      }
      application = text;
    }
    const rejected = status === 'REJECTED' ? { rejectionReason: parseReason(input.reason), rejectedAt: new Date() } : { rejectionReason: null, rejectedAt: null };
    const saved = await this.supplies.save({ producerId, amapId, status, application, ...rejected }, current?.status);
    if (!saved) throw changeNotAllowed(); // the other side changed it at the same moment
    return { supply: view(saved.supply), created: saved.created };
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

const rejection = (s: Supply) => ({ rejectionReason: s.rejectionReason ?? null, rejectedAt: s.rejectedAt ?? null });
const view = (s: Supply): SupplyView => ({ ...s, active: isActiveSupply(s) });
