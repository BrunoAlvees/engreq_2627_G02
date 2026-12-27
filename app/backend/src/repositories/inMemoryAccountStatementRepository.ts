import type { AccountStatementRepository, PeriodCalculation } from '../domain/accountStatement.js';

// In-memory storage of the US5 calculations (tests; production uses PostgreSQL since Sprint 2, backlog B-07).
export class InMemoryAccountStatementRepository implements AccountStatementRepository {
  private calculations = new Map<string, PeriodCalculation>();

  async saveCalculation(c: PeriodCalculation) {
    this.calculations.set(c.periodId, c); // a new calculation replaces the period's statements (AC9)
    return c;
  }
  async findCalculation(periodId: string) {
    return this.calculations.get(periodId);
  }
}
