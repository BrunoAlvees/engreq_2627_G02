// The domain's error class lives in domain/types.ts (US1); app.ts turns it into the matching HTTP status.
// US2 adds two helpers for its own errors.
import { DomainError } from './types.js';

export { DomainError };

export const invalid = (code: string, message: string) => new DomainError(422, code, message);
export const notFound = (what: string) => new DomainError(404, 'NOT_FOUND', `${what} not found`);
