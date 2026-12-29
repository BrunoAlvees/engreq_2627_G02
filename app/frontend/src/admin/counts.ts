// Message key for a count: the singular text for exactly one.
export const countKey = <K extends string>(key: K, n: number): K | `${K}One` => (n === 1 ? `${key}One` : key)
