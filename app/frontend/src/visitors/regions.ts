import type { Lang } from '../i18n/language.ts'

// US10 (Q-US10-1, provisional): a region is the district of the AMAP's delivery place, or an autonomous region.
// Same list as the backend (src/domain/region.ts). Names in Portuguese; English only where it has its own name.
export const REGIONS = [
  'AVEIRO', 'BEJA', 'BRAGA', 'BRAGANCA', 'CASTELO_BRANCO', 'COIMBRA', 'EVORA', 'FARO', 'GUARDA', 'LEIRIA', 'LISBOA',
  'PORTALEGRE', 'PORTO', 'SANTAREM', 'SETUBAL', 'VIANA_DO_CASTELO', 'VILA_REAL', 'VISEU', 'ACORES', 'MADEIRA',
] as const
export type Region = (typeof REGIONS)[number]

const NAMES: Record<Region, string> = {
  AVEIRO: 'Aveiro', BEJA: 'Beja', BRAGA: 'Braga', BRAGANCA: 'Bragança', CASTELO_BRANCO: 'Castelo Branco', COIMBRA: 'Coimbra',
  EVORA: 'Évora', FARO: 'Faro', GUARDA: 'Guarda', LEIRIA: 'Leiria', LISBOA: 'Lisboa', PORTALEGRE: 'Portalegre', PORTO: 'Porto',
  SANTAREM: 'Santarém', SETUBAL: 'Setúbal', VIANA_DO_CASTELO: 'Viana do Castelo', VILA_REAL: 'Vila Real', VISEU: 'Viseu',
  ACORES: 'Açores', MADEIRA: 'Madeira',
}
const ENGLISH: Partial<Record<Region, string>> = { LISBOA: 'Lisbon', ACORES: 'Azores' }

export const regionName = (region: Region, lang: Lang) => (lang === 'en' && ENGLISH[region]) || NAMES[region]
export const isRegion = (value: string | null): value is Region => value !== null && (REGIONS as readonly string[]).includes(value)
