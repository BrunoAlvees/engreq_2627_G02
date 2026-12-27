import { invalid } from './errors.js';

// US10: "Como visitante quero poder ver a oferta dos produtores nas AMAP activas na minha região."
// Q-US10-1 (no answer from the client yet; provisional group decision): a region is the district of the AMAP's
// delivery place, or one of the two autonomous regions. The visitor picks one from this list (Q-US10-5: nothing about
// the visitor is detected or stored). Domain model proposal (Bruno owns the model): AMAP.region, a Region.
export const REGIONS = [
  'AVEIRO', 'BEJA', 'BRAGA', 'BRAGANCA', 'CASTELO_BRANCO', 'COIMBRA', 'EVORA', 'FARO', 'GUARDA', 'LEIRIA', 'LISBOA',
  'PORTALEGRE', 'PORTO', 'SANTAREM', 'SETUBAL', 'VIANA_DO_CASTELO', 'VILA_REAL', 'VISEU', 'ACORES', 'MADEIRA',
] as const;
export type Region = (typeof REGIONS)[number];

export const isRegion = (value: unknown): value is Region => typeof value === 'string' && (REGIONS as readonly string[]).includes(value);

// A region sent to the API: one of REGIONS, or 422 INVALID_REGION.
export function parseRegion(value: unknown): Region {
  if (!isRegion(value)) throw invalid('INVALID_REGION', `region must be one of ${REGIONS.join(', ')}`);
  return value;
}
