// An error answered by the API: the code (e.g. DUPLICATE_DELIVERY_DATE) lets each screen show it in the user's language.
export class ApiError extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}
