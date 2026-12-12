import {
  activityQuerySchema,
  createExpenseInputSchema,
  createGroupInputSchema,
  createRecurringBillInputSchema,
  createSettlementInputSchema,
  expenseListQuerySchema,
  joinGroupInputSchema,
  loginInputSchema,
  registerInputSchema,
  replaceExpenseInputSchema,
  statementQuerySchema,
  updateRecurringBillInputSchema,
  voidEntryInputSchema,
} from '@splitspace/shared';
import { Router, type RequestHandler } from 'express';

import type { AppEnv } from '../config/env';
import { analyticsController } from '../controllers/analytics.controller';
import { createAuthController } from '../controllers/auth.controller';
import { expenseController } from '../controllers/expense.controller';
import { groupController } from '../controllers/group.controller';
import { recurringController } from '../controllers/recurring.controller';
import { settlementController } from '../controllers/settlement.controller';
import { requireAuth } from '../middleware/auth';
import { validateBody, validateQuery } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';

export function createApiRouter(env: AppEnv, authRateLimiter: RequestHandler): Router {
  const router = Router();
  const authCtrl = createAuthController(env);
  const authenticated = requireAuth(env);

  router.get('/health', (_req, res) => {
    res.status(200).json({ data: { status: 'ok' } });
  });

  // Auth routes (rate-limited)
  router.post(
    '/auth/register',
    authRateLimiter,
    validateBody(registerInputSchema),
    asyncHandler((req, res) => authCtrl.register(req, res)),
  );
  router.post(
    '/auth/login',
    authRateLimiter,
    validateBody(loginInputSchema),
    asyncHandler((req, res) => authCtrl.login(req, res)),
  );
  router.post('/auth/logout', authRateLimiter, (req, res) => {
    authCtrl.logout(req, res);
  });
  router.get(
    '/auth/me',
    authenticated,
    asyncHandler((req, res) => authCtrl.me(req, res)),
  );

  // Groups
  router.post(
    '/groups',
    authenticated,
    validateBody(createGroupInputSchema),
    asyncHandler((req, res) => groupController.create(req, res)),
  );
  router.get(
    '/groups',
    authenticated,
    asyncHandler((req, res) => groupController.list(req, res)),
  );
  router.post(
    '/groups/join',
    authenticated,
    validateBody(joinGroupInputSchema),
    asyncHandler((req, res) => groupController.join(req, res)),
  );
  router.get(
    '/groups/:id',
    authenticated,
    asyncHandler((req, res) => groupController.getById(req, res)),
  );
  router.get(
    '/groups/:id/members',
    authenticated,
    asyncHandler((req, res) => groupController.members(req, res)),
  );

  // Expenses & void/replace
  router.post(
    '/groups/:id/expenses',
    authenticated,
    validateBody(createExpenseInputSchema),
    asyncHandler((req, res) => expenseController.create(req, res)),
  );
  router.get(
    '/groups/:id/expenses',
    authenticated,
    validateQuery(expenseListQuerySchema),
    asyncHandler((req, res) => expenseController.list(req, res)),
  );
  router.post(
    '/expenses/:id/void',
    authenticated,
    validateBody(voidEntryInputSchema),
    asyncHandler((req, res) => expenseController.voidById(req, res)),
  );
  router.post(
    '/expenses/:id/replace',
    authenticated,
    validateBody(replaceExpenseInputSchema),
    asyncHandler((req, res) => expenseController.replaceById(req, res)),
  );

  // Settlements
  router.post(
    '/groups/:id/settlements',
    authenticated,
    validateBody(createSettlementInputSchema),
    asyncHandler((req, res) => settlementController.create(req, res)),
  );
  router.get(
    '/groups/:id/settlements',
    authenticated,
    asyncHandler((req, res) => settlementController.list(req, res)),
  );
  router.post(
    '/settlements/:id/void',
    authenticated,
    validateBody(voidEntryInputSchema),
    asyncHandler((req, res) => settlementController.voidById(req, res)),
  );

  // Balances & simplification
  router.get(
    '/groups/:id/balances',
    authenticated,
    asyncHandler((req, res) => analyticsController.balances(req, res)),
  );

  // Recurring bills
  router.post(
    '/groups/:id/recurring',
    authenticated,
    validateBody(createRecurringBillInputSchema),
    asyncHandler((req, res) => recurringController.create(req, res)),
  );
  router.get(
    '/groups/:id/recurring',
    authenticated,
    asyncHandler((req, res) => recurringController.list(req, res)),
  );
  router.patch(
    '/groups/:id/recurring/:billId',
    authenticated,
    validateBody(updateRecurringBillInputSchema),
    asyncHandler((req, res) => recurringController.update(req, res)),
  );
  router.delete(
    '/groups/:id/recurring/:billId',
    authenticated,
    asyncHandler((req, res) => recurringController.remove(req, res)),
  );
  router.post(
    '/groups/:id/recurring/materialize',
    authenticated,
    asyncHandler((req, res) => recurringController.materialize(req, res)),
  );

  // Statements & Activity
  router.get(
    '/groups/:id/statement',
    authenticated,
    validateQuery(statementQuerySchema),
    asyncHandler((req, res) => analyticsController.statement(req, res)),
  );
  router.get(
    '/groups/:id/activity',
    authenticated,
    validateQuery(activityQuerySchema),
    asyncHandler((req, res) => analyticsController.activity(req, res)),
  );

  return router;
}
