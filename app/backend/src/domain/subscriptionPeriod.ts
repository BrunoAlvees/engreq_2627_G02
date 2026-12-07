import { randomUUID } from 'node:crypto';
import { CalendarDate, DateRange } from './calendarDate.js';
import { invalid, notFound } from './errors.js';

// US2: "As an AMAP Manager I want to define a subscription period (...) with start and end dates".
// Names follow the domain model (docs/tp2/diagrams/domainModel/DomainModelTP2EN.md).

// An AMAP using the platform (multi-AMAP, NFR-22). Minimal until T6 (authentication and roles).
export interface AMAP {
  id: string;
  name: string;
}

// Sprint 1 has only two statuses (proposal P2 in the US2 story file): a period is created as DRAFT and the
// manager OPENs it once its delivery dates are set (P1, SRS Table 70).
export const PERIOD_STATUSES = ['DRAFT', 'OPEN'] as const;
export type SubscriptionPeriodStatus = (typeof PERIOD_STATUSES)[number];

// The length (e.g. six months) is not stored: it is the result of the start and end dates (P3).
export interface SubscriptionPeriod {
  id: string;
  amapId: string;
  dates: DateRange;
  status: SubscriptionPeriodStatus;
}

// Storage port: the service does not know whether data lives in PostgreSQL or in memory (tests).
export interface SubscriptionPeriodRepository {
  addAmap(a: AMAP): Promise<AMAP>;
  findAmap(id: string): Promise<AMAP | undefined>;
  listAmaps(): Promise<AMAP[]>;
  addPeriod(p: SubscriptionPeriod): Promise<SubscriptionPeriod>;
  findPeriod(id: string): Promise<SubscriptionPeriod | undefined>;
  listPeriods(amapId: string): Promise<SubscriptionPeriod[]>; // ordered by start date
}

export interface AmapInput {
  name?: unknown;
}
export interface SubscriptionPeriodInput {
  start?: unknown;
  end?: unknown;
}

export class SubscriptionPeriodService {
  constructor(private readonly repo: SubscriptionPeriodRepository) {}

  // AMAPs are created here only so that periods have an owner: T6 (João) replaces this.
  async createAmap(input: AmapInput): Promise<AMAP> {
    if (typeof input.name !== 'string' || input.name.trim() === '') {
      throw invalid('INVALID_FIELD', 'name is required');
    }
    return this.repo.addAmap({ id: randomUUID(), name: input.name.trim() });
  }

  listAmaps(): Promise<AMAP[]> {
    return this.repo.listAmaps();
  }

  // AC1: a period has a start and an end date, the end after the start, and starts as DRAFT.
  async createPeriod(amapId: string, input: SubscriptionPeriodInput): Promise<SubscriptionPeriod> {
    await this.amap(amapId);
    const dates = DateRange.of(CalendarDate.parse(input.start, 'start'), CalendarDate.parse(input.end, 'end'));
    return this.repo.addPeriod({ id: randomUUID(), amapId, dates, status: 'DRAFT' });
  }

  // AC6: the periods of one AMAP, by start date.
  async listPeriods(amapId: string): Promise<SubscriptionPeriod[]> {
    await this.amap(amapId);
    return this.repo.listPeriods(amapId);
  }

  async getPeriod(id: string): Promise<SubscriptionPeriod> {
    const period = await this.repo.findPeriod(id);
    if (!period) throw notFound('Subscription period');
    return period;
  }

  private async amap(id: string): Promise<AMAP> {
    const amap = await this.repo.findAmap(id);
    if (!amap) throw notFound('AMAP');
    return amap;
  }
}

// JSON shape of a period in the API: dates as "YYYY-MM-DD".
export function periodToJson(p: SubscriptionPeriod) {
  return { id: p.id, amapId: p.amapId, start: p.dates.start.toString(), end: p.dates.end.toString(), status: p.status };
}
