import { randomUUID } from 'node:crypto';
import { CalendarDate, DateRange } from './calendarDate.js';
import { DomainError, invalid, notFound } from './errors.js';
import { parseRegion, type Region } from './region.js';
import {
  addressesOf,
  type EmailSender,
  type NotificationResult,
  periodOpenedEmail,
  type ProducerDirectory,
} from './notification.js';

// US2: "As an AMAP Manager I want to define a subscription period (...) with start and end dates".
// Names follow the domain model (docs/tp2/diagrams/domainModel/DomainModelTP2EN.md).

// An AMAP using the platform (multi-AMAP, NFR-22). Minimal until T6 (authentication and roles).
export interface AMAP {
  id: string;
  name: string;
  region?: Region | null; // US10: the district of its delivery place (provisional, Q-US10-1); none until FAIR sets it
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
  // Subscription deadline (TP1 FR-17; domain model D17, Bruno 10/12): the last day co-producers can subscribe,
  // change or cancel (US4), so the producers know what to harvest. Before the first delivery date. Optional: none
  // set means each subscription can be changed until the day before its own first delivery (US4 rule).
  subscriptionDeadline?: CalendarDate | null;
}

// Storage port: the service does not know whether data lives in PostgreSQL or in memory (tests).
export interface SubscriptionPeriodRepository {
  addAmap(a: AMAP): Promise<AMAP>;
  findAmap(id: string): Promise<AMAP | undefined>;
  listAmaps(): Promise<AMAP[]>;
  setAmapRegion(id: string, region: Region | null): Promise<boolean>; // US10; false if there is no such AMAP
  addPeriod(p: SubscriptionPeriod): Promise<SubscriptionPeriod>;
  findPeriod(id: string): Promise<SubscriptionPeriod | undefined>;
  listPeriods(amapId: string): Promise<SubscriptionPeriod[]>; // ordered by start date
  // Fails with DUPLICATE_DELIVERY_DATE (409) if the period already has that date (AC3).
  addDeliveryDate(d: DeliveryDate): Promise<DeliveryDate>;
  // False if that period has no such date (e.g. it was removed a moment ago by another request).
  removeDeliveryDate(periodId: string, id: string): Promise<boolean>;
  // Change start and end, or delete the period with its dates, only while it is a draft; false if it was not.
  updatePeriodDates(id: string, dates: DateRange): Promise<boolean>;
  deletePeriod(id: string): Promise<boolean>;
  // DRAFT → OPEN only if the period is still a draft; false if it was not (two managers opening at once).
  openPeriod(id: string): Promise<boolean>;
  setSubscriptionDeadline(id: string, deadline: CalendarDate | null): Promise<boolean>;
}

export interface AmapInput {
  name?: unknown;
  region?: unknown; // US10: optional when creating; a Region
}
export interface SubscriptionPeriodInput {
  start?: unknown;
  end?: unknown;
}
export interface OpeningInput {
  subscriptionDeadline?: unknown; // YYYY-MM-DD, optional
}
export interface DeliveryDateInput {
  date?: unknown;
}

const alreadyOpen = () => new DomainError(409, 'PERIOD_ALREADY_OPEN', 'the period is already open');
const notDraft = () =>
  new DomainError(409, 'PERIOD_NOT_DRAFT', 'an open period cannot be changed (its dates or its delivery dates)');
const notificationsNotReady = () =>
  new DomainError(409, 'NOTIFICATIONS_NOT_READY', 'the producers cannot be notified yet (US2 step 5b), so the period cannot be opened');

// Decision Q-US2-3 (Liane, 09/12): the periods of one AMAP follow each other and never share a day, so that
// "the previous period" (US5 balances) and the period of a delivery (US7 KPIs) are always one. Back-to-back
// periods (one ends 31/03, the next starts 01/04) are allowed; other AMAPs are not affected (NFR-22).
const periodOverlap = (other: SubscriptionPeriod) =>
  new DomainError(409, 'PERIOD_OVERLAP', `the AMAP already has a period from ${other.dates.start.toDisplay()} to ${other.dates.end.toDisplay()} on some of these days`);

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
    // US10: the region only when given, so an AMAP without one keeps the shape it had before
    const region = input.region === undefined || input.region === null || input.region === '' ? undefined : parseRegion(input.region);
    return this.repo.addAmap({ id: randomUUID(), name: input.name.trim(), ...(region && { region }) });
  }

  // US10: the FAIR administrator sets or clears (null) the region of an AMAP, so it can be found by region.
  async setAmapRegion(id: string, input: { region?: unknown }): Promise<AMAP> {
    if (input.region === undefined) throw invalid('INVALID_REGION', 'region is required (null to clear it)');
    const region = input.region === null ? null : parseRegion(input.region);
    if (!(await this.repo.setAmapRegion(id, region))) throw notFound('AMAP');
    return this.amap(id);
  }

  listAmaps(): Promise<AMAP[]> {
    return this.repo.listAmaps();
  }

  // AC1: a period has a start and an end date, the end after the start, and starts as DRAFT.
  async createPeriod(amapId: string, input: SubscriptionPeriodInput): Promise<SubscriptionPeriod> {
    await this.amap(amapId);
    const dates = DateRange.of(CalendarDate.parse(input.start, 'start'), CalendarDate.parse(input.end, 'end'));
    await this.refuseOverlap(amapId, dates);
    return this.repo.addPeriod({ id: randomUUID(), amapId, dates, status: 'DRAFT', deliveryDates: [] });
  }

  // AC5 "change" (code review D2): correct the start or end of a draft period. Its delivery dates must stay inside.
  async updatePeriod(id: string, input: SubscriptionPeriodInput): Promise<SubscriptionPeriod> {
    const period = await this.draftPeriod(id);
    if (input.start === undefined && input.end === undefined) throw invalid('INVALID_FIELD', 'start or end is required');
    const dates = DateRange.of(
      input.start === undefined ? period.dates.start : CalendarDate.parse(input.start, 'start'),
      input.end === undefined ? period.dates.end : CalendarDate.parse(input.end, 'end'),
    );
    const outside = period.deliveryDates.find((d) => !dates.contains(d.date));
    if (outside) {
      throw invalid('DATE_OUTSIDE_PERIOD', `the delivery date ${outside.date.toDisplay()} would be outside the period ${dates.start.toDisplay()} to ${dates.end.toDisplay()}`);
    }
    await this.refuseOverlap(period.amapId, dates, id);
    if (!(await this.repo.updatePeriodDates(id, dates))) throw notDraft();
    return this.getPeriod(id);
  }

  // Code review D2: a draft period can be deleted (with its delivery dates); an open one cannot.
  async deletePeriod(id: string): Promise<void> {
    await this.draftPeriod(id);
    if (!(await this.repo.deletePeriod(id))) throw notDraft();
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
    // D17 (Liane's review, 12/12): the subscription deadline stays before the first delivery, also when an earlier
    // delivery date is added after the deadline was set.
    if (period.subscriptionDeadline && date.compareTo(period.subscriptionDeadline) <= 0) {
      throw invalid('DELIVERY_NOT_AFTER_DEADLINE', `${date.toDisplay()} is not after the subscription deadline ${period.subscriptionDeadline.toDisplay()}`);
    }
    return this.repo.addDeliveryDate({ id: randomUUID(), periodId, date });
  }

  async listDeliveryDates(periodId: string): Promise<DeliveryDate[]> {
    return (await this.getPeriod(periodId)).deliveryDates;
  }

  // Story map MVP: a date can be removed while the period is a draft (AC7: not once it is open).
  async removeDeliveryDate(periodId: string, deliveryDateId: string): Promise<void> {
    const period = await this.draftPeriod(periodId);
    if (!(await this.repo.removeDeliveryDate(periodId, deliveryDateId))) throw notFound('Delivery date');
  }

  // Code review D1: false while the producers cannot be read; the screen then disables opening.
  notificationsReady(): boolean {
    return this.producers.ready;
  }

  // AC4 and AC7: the manager opens a draft period once; its active producers are emailed with the dates (P1, P4).
  // A failed email is reported and does not undo the opening (SRS use case FR-35, exceptions).
  async openPeriod(id: string, input: OpeningInput = {}): Promise<PeriodOpening> {
    const period = await this.getPeriod(id);
    if (period.status !== 'DRAFT') throw alreadyOpen();
    if (period.deliveryDates.length === 0) {
      throw invalid('NO_DELIVERY_DATES', 'add at least one delivery date before opening the period'); // proposal P7
    }
    // FR-17: the manager may give the subscription deadline when opening (it can be changed later).
    const deadline = this.deadline(period, input.subscriptionDeadline);
    if (!this.producers.ready) throw notificationsNotReady(); // code review D1
    // Read the AMAP and its producers before opening: if this fails, the period is still a draft (code review P2).
    const amap = await this.amap(period.amapId);
    const producers = await this.producers.activeProducersOf(period.amapId);
    if (!(await this.repo.openPeriod(id))) throw alreadyOpen();
    if (deadline !== undefined) await this.repo.setSubscriptionDeadline(id, deadline);
    const opened: SubscriptionPeriod = { ...period, status: 'OPEN', subscriptionDeadline: deadline ?? period.subscriptionDeadline ?? null };

    // The emails go out at the same time (one per farm), so the answer does not wait for them one after another.
    const notifications: NotificationResult[] = await Promise.all(
      producers.map(async (producer): Promise<NotificationResult> => {
        const result = { producerId: producer.id, producerName: producer.name, channel: 'EMAIL' as const };
        // A farm with no contact email yet is reported, not skipped silently (proposal P6).
        const addresses = addressesOf(producer);
        if (addresses.length === 0) {
          await this.email.unreachable?.('PERIOD_OPENED', period.amapId, producer.name); // T8: stored (AC2, AC6)
          return { ...result, status: 'FAILED', reason: 'NO_EMAIL_ADDRESS' };
        }
        try {
          await this.email.send(periodOpenedEmail({ ...producer, email: addresses.join(', ') }, amap.name, opened));
          return { ...result, status: 'SENT' };
        } catch (err) {
          console.error(`Email to producer ${producer.id} failed`, err);
          return { ...result, status: 'FAILED', reason: 'SEND_ERROR' };
        }
      }),
    );
    return { period: opened, notifications };
  }

  // FR-17: set, change or remove (null) the subscription deadline of a period, draft or open.
  // Only an explicit `{ "date": null }` removes it: a missing or empty `date` is refused (Liane's review, 12/12), so a
  // mistyped request cannot remove the deadline without an error.
  async setSubscriptionDeadline(id: string, input: { date?: unknown }): Promise<SubscriptionPeriod> {
    const period = await this.getPeriod(id);
    if (input.date === undefined || input.date === '') {
      throw invalid('INVALID_FIELD', 'date is required: YYYY-MM-DD, or null to remove the deadline');
    }
    const deadline = input.date === null ? null : (this.deadline(period, input.date) ?? null);
    await this.repo.setSubscriptionDeadline(id, deadline);
    return this.getPeriod(id);
  }

  // The deadline must come before the first delivery (06/10 interview: "orders until the 4th, first delivery on
  // the 7th"); undefined when none is given.
  private deadline(period: SubscriptionPeriod, value: unknown): CalendarDate | undefined {
    if (value === undefined || value === null || value === '') return undefined;
    const date = CalendarDate.parse(value, 'subscriptionDeadline');
    const first = period.deliveryDates[0]?.date;
    if (first ? date.compareTo(first) >= 0 : date.compareTo(period.dates.end) > 0) {
      throw invalid('DEADLINE_AFTER_FIRST_DELIVERY', 'the subscription deadline must be before the first delivery date');
    }
    return date;
  }

  // Q-US2-3: no two periods of the same AMAP share a day (the period being changed is left out).
  private async refuseOverlap(amapId: string, dates: DateRange, exceptId?: string): Promise<void> {
    const other = (await this.repo.listPeriods(amapId)).find((p) => p.id !== exceptId && p.dates.overlaps(dates));
    if (other) throw periodOverlap(other);
  }

  private async draftPeriod(id: string): Promise<SubscriptionPeriod> {
    const period = await this.getPeriod(id);
    if (period.status !== 'DRAFT') throw notDraft();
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
    // Only when set, so the US2 answers stay as they were for periods without one.
    ...(p.subscriptionDeadline && { subscriptionDeadline: p.subscriptionDeadline.toString() }),
  };
}
