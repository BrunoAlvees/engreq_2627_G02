// Error raised by the domain; app.ts turns it into the matching HTTP status.
// US1 (branch us1-product-catalogue) has the same class in domain/types.ts: when both stories are
// in main, keep one class with all the statuses.
export class DomainError extends Error {
  constructor(
    public readonly status: 403 | 404 | 409 | 422,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const invalid = (code: string, message: string) => new DomainError(422, code, message);
export const notFound = (what: string) => new DomainError(404, 'NOT_FOUND', `${what} not found`);
