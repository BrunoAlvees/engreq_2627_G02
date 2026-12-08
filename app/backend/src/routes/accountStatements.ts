import { Router } from 'express';
import { type AccountStatementService, calculationToJson } from '../domain/accountStatement.js';

// REST resources of US5: the account statements of a subscription period.
// Only the AMAP Manager may use them; that check waits for authentication and roles (T6, João).
export function accountStatementRouter(service: AccountStatementService): Router {
  const router = Router();

  // Trigger the calculation (AC1–AC6, AC8, AC9): 201 the first time (statements created), 200 when it replaces an
  // earlier calculation; 404 unknown period; 409 cannot be calculated; 422 invalid subscription or payment data.
  router.post('/subscription-periods/:id/account-statements', async (req, res) => {
    const { calculation, created } = await service.calculate(req.params.id);
    res
      .status(created ? 201 : 200)
      .location(`/api/subscription-periods/${req.params.id}/account-statements`)
      .json(calculationToJson(req.params.id, calculation));
  });

  // Read the statements (AC7): 200, with calculatedAt null and empty lists if the period was not calculated yet.
  router.get('/subscription-periods/:id/account-statements', async (req, res) =>
    res.json(calculationToJson(req.params.id, await service.get(req.params.id))),
  );

  return router;
}
