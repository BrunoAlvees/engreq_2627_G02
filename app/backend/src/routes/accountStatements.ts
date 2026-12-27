import { Router } from 'express';
import { type AccountStatementService, amapPaymentToJson, calculationToJson } from '../domain/accountStatement.js';
import type { NotificationEvents } from '../notifications/notificationEvents.js';

// REST resources of US5: the account statements of a subscription period.
// Only a manager of the period's AMAP may use them (T6 rule in src/access/policy.ts).
// T8: `events` sends each co-producer and farm their own amounts when they are calculated (N5).
export function accountStatementRouter(service: AccountStatementService, events?: NotificationEvents): Router {
  const router = Router();

  // Trigger the calculation (AC1–AC6, AC8, AC9): 201 the first time (statements created), 200 when it replaces an
  // earlier calculation; 404 unknown period; 409 cannot be calculated; 422 invalid subscription or payment data.
  router.post('/subscription-periods/:id/account-statements', async (req, res) => {
    const { calculation, created } = await service.calculate(req.params.id);
    await events?.amountsCalculated(calculation);
    res
      .status(created ? 201 : 200)
      .location(`/api/subscription-periods/${req.params.id}/account-statements`)
      .json(calculationToJson(req.params.id, calculation));
  });

  // Read the statements (AC7): 200, with calculatedAt null and empty lists if the period was not calculated yet.
  router.get('/subscription-periods/:id/account-statements', async (req, res) =>
    res.json(calculationToJson(req.params.id, await service.get(req.params.id))),
  );

  // Sprint 2 (account aggregation, AC12): record a payment from a co-producer to the AMAP (holder CO_PRODUCER) or
  // from the AMAP to a producer (holder PRODUCER). Body: { holder: { kind, id }, amount: { cents }, method, paidOn? }.
  // 201; 404 unknown period; 409 PERIOD_NOT_CALCULATED; 422 INVALID_HOLDER, HOLDER_NOT_IN_PERIOD, INVALID_AMOUNT,
  // INVALID_METHOD, DATE_IN_FUTURE or an invalid date. It counts in the next calculation.
  router.post('/subscription-periods/:id/amap-payments', async (req, res) => {
    res.status(201).json(amapPaymentToJson(await service.recordPayment(req.params.id, req.body ?? {})));
  });

  // The payments through the AMAP recorded in the period (200, oldest first); 404 unknown period.
  router.get('/subscription-periods/:id/amap-payments', async (req, res) =>
    res.json((await service.listPayments(req.params.id)).map(amapPaymentToJson)),
  );

  return router;
}
