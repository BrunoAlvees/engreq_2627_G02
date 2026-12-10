import { invalid } from './errors.js';

// A day in the calendar, with no time and no time zone (a delivery happens "on 13/01/2027").
// The API exchanges it as ISO 8601 "YYYY-MM-DD"; screens show it as dd/mm/yyyy (TP1 NFR-14).
export class CalendarDate {
  private constructor(readonly year: number, readonly month: number, readonly day: number) {}

  // Accepts only real dates in "YYYY-MM-DD" (e.g. 2027-02-30 is refused).
  static parse(value: unknown, field: string): CalendarDate {
    const match = typeof value === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
    if (match) {
      const [y, m, d] = match.slice(1).map(Number);
      const asUtc = new Date(Date.UTC(y, m - 1, d));
      if (asUtc.getUTCFullYear() === y && asUtc.getUTCMonth() === m - 1 && asUtc.getUTCDate() === d) {
        return new CalendarDate(y, m, d);
      }
    }
    throw invalid('INVALID_DATE', `${field} must be a real date in the format YYYY-MM-DD`);
  }

  // From a database DATE column (Prisma returns it as a JavaScript Date at 00:00 UTC).
  static fromUtcDate(date: Date): CalendarDate {
    return new CalendarDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
  }

  toUtcDate(): Date {
    return new Date(Date.UTC(this.year, this.month - 1, this.day));
  }

  toString(): string {
    const pad = (n: number, size = 2) => String(n).padStart(size, '0');
    return `${pad(this.year, 4)}-${pad(this.month)}-${pad(this.day)}`;
  }

  // How people read it: dd/mm/yyyy (TP1 NFR-14).
  toDisplay(): string {
    const pad = (n: number, size = 2) => String(n).padStart(size, '0');
    return `${pad(this.day)}/${pad(this.month)}/${pad(this.year, 4)}`;
  }

  toJSON(): string {
    return this.toString();
  }

  compareTo(other: CalendarDate): number {
    return this.toString().localeCompare(other.toString());
  }
}

// Start and end of something, both included (e.g. a subscription period).
// Same day n months later (the last day of the month when that day does not exist). Monthly instalments (US3, US4).
export function addMonths(d: CalendarDate, n: number): CalendarDate {
  const month0 = d.month - 1 + n;
  const year = d.year + Math.floor(month0 / 12);
  const month = (month0 % 12) + 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return CalendarDate.parse(`${year}-${String(month).padStart(2, '0')}-${String(Math.min(d.day, last)).padStart(2, '0')}`, 'date');
}

// How many monthly instalments, the first on `first` and then the same day of each following month, are due by
// `last` (domain model D18: a period is paid within the period).
export function monthlyInstalmentsBy(first: CalendarDate, last: CalendarDate): number {
  let n = 0;
  while (addMonths(first, n).compareTo(last) <= 0) n++;
  return n;
}

export class DateRange {
  private constructor(readonly start: CalendarDate, readonly end: CalendarDate) {}

  // The end must be after the start (US2, AC1).
  static of(start: CalendarDate, end: CalendarDate): DateRange {
    if (end.compareTo(start) <= 0) throw invalid('INVALID_DATE_RANGE', 'end date must be after start date');
    return new DateRange(start, end);
  }

  contains(date: CalendarDate): boolean {
    return date.compareTo(this.start) >= 0 && date.compareTo(this.end) <= 0;
  }

  // True if both ranges share at least one day (both ends included): 01/01-31/03 and 01/04-30/06 do not.
  overlaps(other: DateRange): boolean {
    return this.start.compareTo(other.end) <= 0 && other.start.compareTo(this.end) <= 0;
  }
}
