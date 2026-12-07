import { randomUUID } from 'node:crypto';
import { CalendarDate, DateRange } from './calendarDate.js';
import { DomainError, invalid, notFound } from './errors.js';
import { type EmailSender, type NotificationResult, periodOpenedEmail, type ProducerDirectory } from './notification.js';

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

// A date on which deliveries take place, inside its period (brief: "dentro do período"). It has an id so that
// later stories (US3 offer lines, US4 subscription lines) can point to it.
export interface DeliveryDate {
  id: string;
  periodId: string;
  date: CalendarDate;
}

// The length (e.g. six months) is not stored: it is the result of the start and end dates (P3).
export interface SubscriptionPeriod {
  id: string;
  amapId: string;
  dates: DateRange;
  status: SubscriptionPeriodStatus;
  deliveryDates: DeliveryDate[]; // ordered by date
}

// Storage port: the service does not know whether data lives in PostgreSQL or in memory (tests).
export interface SubscriptionPeriodRepository {
  addAmap(a: AMAP): Promise<AMAP>;
  findAmap(id: string): Promise<AMAP | undefined>;
  listAmaps(): Promise<AMAP[]>;
  addPeriod(p: SubscriptionPeriod): Promise<SubscriptionPeriod>;
  findPeriod(id: string): Promise<SubscriptionPeriod | undefined>;
  listPeriods(amapId: string): Promise<SubscriptionPeriod[]>; // ordered by start date
  // Fails with DUPLICATE_DELIVERY_DATE (409) if the period already has that date (AC3).
  addDeliveryDate(d: DeliveryDate): Promise<DeliveryDate>;
  removeDeliveryDate(id: string): Promise<void>;
  // DRAFT → OPEN only if the period is still a draft; false if it was not (two managers opening at once).
  openPeriod(id: string): Promise<boolean>;
}

export interface AmapInput {
  name?: unknown;
}
export interface SubscriptionPeriodInput {
  start?: unknown;
  end?: unknown;
}
export interface DeliveryDateInput {
  date?: unknown;
}

const alreadyOpen = () => new DomainError(409, 'PERIOD_ALREADY_OPEN', 'the period is already open');

export const duplicateDeliveryDate = (date: CalendarDate) =>
  new DomainError(409, 'DUPLICATE_DELIVERY_DATE', `the period already has a delivery on ${date.toDisplay()}`);

export interface PeriodOpening {
  period: SubscriptionPeriod;
  notifications: NotificationResult[];
}

export class SubscriptionPeriodService {
  constructor(
    private readonly repo: SubscriptionPeriodRepository,
    private readonly producers: ProducerDirectory,
    private readonly email: EmailSender,
  ) {}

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
    return this.repo.addPeriod({ id: randomUUID(), amapId, dates, status: 'DRAFT', deliveryDates: [] });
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

  // AC2: a delivery date must be inside the period. AC3: no date twice. AC7: only while the period is a draft.
  async addDeliveryDate(periodId: string, input: DeliveryDateInput): Promise<DeliveryDate> {
    const period = await this.draftPeriod(periodId);
    const date = CalendarDate.parse(input.date, 'date');
    if (!period.dates.contains(date)) {
      throw invalid('DATE_OUTSIDE_PERIOD', `${date.toDisplay()} is outside the period ${period.dates.start.toDisplay()} to ${period.dates.end.toDisplay()}`);
    }
    if (period.deliveryDates.some((d) => d.date.compareTo(date) === 0)) throw duplicateDeliveryDate(date);
    return this.repo.addDeliveryDate({ id: randomUUID(), periodId, date });
  }

  async listDeliveryDates(periodId: string): Promise<DeliveryDate[]> {
    return (await this.getPeriod(periodId)).deliveryDates;
  }

  // Story map MVP: a date can be removed while the period is a draft (AC7: not once it is open).
  async removeDeliveryDate(periodId: string, deliveryDateId: string): Promise<void> {
    const period = await this.draftPeriod(periodId);
    if (!period.deliveryDates.some((d) => d.id === deliveryDateId)) throw notFound('Delivery date');
    await this.repo.removeDeliveryDate(deliveryDateId);
  }

  // AC4 and AC7: the manager opens a draft period once; its active producers are emailed with the dates (P1, P4).
  // A failed email is reported and does not undo the opening (SRS use case FR-35, exceptions).
  async openPeriod(id: string): Promise<PeriodOpening> {
    const period = await this.getPeriod(id);
    if (period.status !== 'DRAFT') throw alreadyOpen();
    if (period.deliveryDates.length === 0) {
      throw invalid('NO_DELIVERY_DATES', 'add at least one delivery date before opening the period'); // proposal P7
    }
    if (!(await this.repo.openPeriod(id))) throw alreadyOpen();
    const opened: SubscriptionPeriod = { ...period, status: 'OPEN' };

    const amap = await this.amap(period.amapId);
    const notifications: NotificationResult[] = [];
    for (const producer of await this.producers.activeProducersOf(period.amapId)) {
      try {
        await this.email.send(periodOpenedEmail(producer, amap.name, opened));
        notifications.push({ producerId: producer.id, channel: 'EMAIL', status: 'SENT' });
      } catch (err) {
        console.error(`Email to producer ${producer.id} failed`, err);
        notifications.push({ producerId: producer.id, channel: 'EMAIL', status: 'FAILED' });
      }
    }
    return { period: opened, notifications };
  }

  private async draftPeriod(id: string): Promise<SubscriptionPeriod> {
    const period = await this.getPeriod(id);
    if (period.status !== 'DRAFT') {
      throw new DomainError(409, 'PERIOD_NOT_DRAFT', 'the delivery dates of an open period cannot be changed');
    }
    return period;
  }

  private async amap(id: string): Promise<AMAP> {
    const amap = await this.repo.findAmap(id);
    if (!amap) throw notFound('AMAP');
    return amap;
  }
}

// JSON shapes in the API: dates as "YYYY-MM-DD".
export function deliveryDateToJson(d: DeliveryDate) {
  return { id: d.id, periodId: d.periodId, date: d.date.toString() };
}

export function periodToJson(p: SubscriptionPeriod) {
  return {
    id: p.id,
    amapId: p.amapId,
    start: p.dates.start.toString(),
    end: p.dates.end.toString(),
    status: p.status,
    deliveryDates: p.deliveryDates.map(deliveryDateToJson),
  };
}
