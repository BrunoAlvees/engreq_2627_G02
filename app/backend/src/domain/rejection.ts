import { invalid } from './errors.js';

// T7 review: the AMAP says why it rejects a farm; the reason is kept and the farm is told.
const MAX_REASON = 500;

export function parseReason(value: unknown): string {
  const reason = typeof value === 'string' ? value.trim() : '';
  if (!reason || reason.length > MAX_REASON) throw invalid('REASON_REQUIRED', `say why, in at most ${MAX_REASON} characters`);
  return reason;
}
