import { Router, type RequestHandler } from "express";
import { idParamSchema } from "@hms/shared";
import { requirePermission } from "../../middleware/rbac.js";
import { asyncHandler, validate } from "../../middleware/validate.js";
import { FeeInvoicesController } from "./fee-invoices.controller.js";
import type { FeeInvoicesService } from "./fee-invoices.service.js";
import {
  generateBatchInvoicesSchema,
  generateInvoiceSchema,
  listFeeInvoicesQuerySchema,
  recordPaymentSchema,
} from "./fee-invoices.validator.js";

/**
 * Fee invoices (`/api/v1/fee-invoices`). Generation is accountant/admin
 * (`fee-invoices:create`); reads are role-scoped in the service (students
 * only their own ledger). Payment recording arrives in PR #50.
 */
export function createFeeInvoicesRouter(
  service: FeeInvoicesService,
  authenticate: RequestHandler,
): Router {
  const controller = new FeeInvoicesController(service);
  const router = Router();

  router.post(
    "/generate-batch",
    authenticate,
    requirePermission("fee-invoices:create"),
    validate({ body: generateBatchInvoicesSchema }),
    asyncHandler(controller.generateBatch),
  );
  router.post(
    "/",
    authenticate,
    requirePermission("fee-invoices:create"),
    validate({ body: generateInvoiceSchema }),
    asyncHandler(controller.generateInvoice),
  );
  router.get(
    "/",
    authenticate,
    requirePermission("fee-invoices:read"),
    validate({ query: listFeeInvoicesQuerySchema }),
    asyncHandler(controller.listInvoices),
  );
  router.get(
    "/:id",
    authenticate,
    requirePermission("fee-invoices:read"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.getInvoice),
  );
  router.post(
    "/:id/payments",
    authenticate,
    requirePermission("fee-invoices:record-payment"),
    validate({ params: idParamSchema, body: recordPaymentSchema }),
    asyncHandler(controller.recordPayment),
  );
  router.get(
    "/:id/payments",
    authenticate,
    requirePermission("fee-invoices:read"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.listPayments),
  );
  router.get(
    "/:id/receipt",
    authenticate,
    requirePermission("fee-invoices:read"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.getReceipt),
  );
  router.post(
    "/:id/cancel",
    authenticate,
    requirePermission("fee-invoices:update"),
    validate({ params: idParamSchema }),
    asyncHandler(controller.cancelInvoice),
  );

  return router;
}
