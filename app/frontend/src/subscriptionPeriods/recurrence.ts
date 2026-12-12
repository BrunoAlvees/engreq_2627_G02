// Helpers for the period form (Bruno, 09/12). Nothing here is stored: a period is still its start and end dates
// (proposal P3) and its DeliveryDates, one by one (domain model). They only fill in the form faster.
// Dates are ISO days (YYYY-MM-DD), computed in UTC so no time zone moves a day.

const DAY = 24 * 60 * 60 * 1000

function toTime(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}
function toIso(time: number) {
  return new Date(time).toISOString().slice(0, 10)
}

// 0 = Sunday … 6 = Saturday, as in JavaScript.
export function weekdayOf(iso: string) {
  return new Date(toTime(iso)).getUTCDay()
}

// The end of a period that lasts `months` from `start`: the day before the same day `months` later
// (01/01/2027 + 6 months → 30/06/2027). When that month has no such day, the period ends on its last day
// (31/08/2027 + 6 months → 29/02/2028, 31/01/2027 + 1 month → 28/02/2027; Liane's review, 12/12): without this,
// JavaScript turns "31 February" into March.
export function endAfterMonths(start: string, months: number) {
  const [y, m, d] = start.split('-').map(Number)
  const lastDayOfMonth = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate()
  if (d > lastDayOfMonth) return toIso(Date.UTC(y, m - 1 + months, lastDayOfMonth))
  return toIso(Date.UTC(y, m - 1 + months, d) - DAY)
}

// The first `weekday` on or after `from`.
export function firstWeekday(from: string, weekday: number) {
  const time = toTime(from)
  const shift = (weekday - new Date(time).getUTCDay() + 7) % 7
  return toIso(time + shift * DAY)
}

// Every `everyWeeks` weeks from `first` until `end` (both included); at most 200 dates.
export function repeatedDates(first: string, end: string, everyWeeks: number) {
  const dates: string[] = []
  const last = toTime(end)
  for (let t = toTime(first); t <= last && dates.length < 200; t += everyWeeks * 7 * DAY) dates.push(toIso(t))
  return dates
}
