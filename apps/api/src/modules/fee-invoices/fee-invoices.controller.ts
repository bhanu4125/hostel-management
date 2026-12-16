import type { Request, Response } from "express";
import { success } from "@hms/shared";
import { unauthorized } from "../../common/errors.js";
import { dateOnly } from "../meal-opt-outs/meal-opt-outs.policy.js";
import type { FeeInvoicesService } from "./fee-invoices.service.js";
import type { Actor } from "./fee-invoices.types.js";
import type {
  GenerateBatchInvoicesInput,
  GenerateInvoiceInput,
  ListFeeInvoicesQuery,
  RecordPaymentInput,
} from "./fee-invoices.validator.js";

export class FeeInvoicesController {
  constructor(private readonly service: FeeInvoicesService) {}

  protected actor(req: Request): Actor {
    if (!req.user) throw unauthorized();
    return { id: req.user.id, role: req.user.role };
  }

  generateInvoice = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as GenerateInvoiceInput;
    const invoice = await this.service.generateInvoice(this.actor(req), {
      studentId: body.studentId,
      semester: body.semester,
      months: body.months,
      rentMinorPerMonth: body.rentMinorPerMonth,
      messMinorPerMonth: body.messMinorPerMonth,
      rebateMonth: body.rebateMonth,
      dueDate: dateOnly(new Date(body.dueDate)),
      description: body.description ?? null,
    });
    res.status(201).json(success(invoice));
  };

  generateBatch = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as GenerateBatchInvoicesInput;
    const result = await this.service.generateBatch(this.actor(req), {
      semester: body.semester,
      months: body.months,
      rentMinorPerMonth: body.rentMinorPerMonth,
      messMinorPerMonth: body.messMinorPerMonth,
      rebateMonth: body.rebateMonth,
      dueDate: dateOnly(new Date(body.dueDate)),
      description: body.description ?? null,
    });
    res.status(201).json(success(result));
  };

  listInvoices = async (req: Request, res: Response): Promise<void> => {
    const result = await this.service.listInvoices(
      this.actor(req),
      req.query as unknown as ListFeeInvoicesQuery,
    );
    res.status(200).json(result);
  };

  getInvoice = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.getInvoice(this.actor(req), req.params["id"] ?? "")));
  };

  recordPayment = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as RecordPaymentInput;
    const result = await this.service.recordPayment(this.actor(req), req.params["id"] ?? "", {
      amountMinor: body.amountMinor,
      method: body.method,
      reference: body.reference ?? null,
      ...(body.paidAt ? { paidAt: new Date(body.paidAt) } : {}),
    });
    res.status(201).json(success(result));
  };

  listPayments = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.listPayments(this.actor(req), req.params["id"] ?? "")));
  };

  getReceipt = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.getReceipt(this.actor(req), req.params["id"] ?? "")));
  };

  cancelInvoice = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.cancelInvoice(this.actor(req), req.params["id"] ?? "")));
  };
}
