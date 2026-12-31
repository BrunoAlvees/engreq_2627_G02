// What the home shows besides the list of things to do: pure helpers.

// The next delivery dates of the periods, soonest first.
export function upcomingDates(periods: { deliveryDates: { date: string }[] }[], today: string, max = 4) {
  return periods
    .flatMap((p) => p.deliveryDates.map((d) => d.date))
    .filter((date) => date >= today)
    .sort()
    .slice(0, max)
}
