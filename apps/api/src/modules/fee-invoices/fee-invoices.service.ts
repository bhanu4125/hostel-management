import { paginate } from "@hms/shared";
import { conflict, forbidden, notFound, validationError } from "../../common/errors.js";
import type { AllocationsRepository } from "../allocations/allocations.repository.js";
import type { StudentLookup } from "../allocations/allocations.types.js";
import type { AuditService } from "../audit/audit.service.js";
import { monthRange, summarizeRebate } from "../meal-opt-outs/meal-opt-outs.policy.js";
import type { MealOptOutsRepository } from "../meal-opt-outs/meal-opt-outs.repository.js";
import { assessLateFine } from "./fee-invoices.fines.js";
import type { FeePaymentsRepository } from "./fee-payments.repository.js";
import {
  DEFAULT_MESS_MINOR_PER_MONTH,
  computeInvoiceTotals,
  effectiveStatus,
  generateInvoiceNumber,
} from "./fee-invoices.policy.js";
import type { FeeInvoicesRepository } from "./fee-invoices.repository.js";
import type {
  Actor,
  FeeInvoiceRecord,
  FeeInvoiceView,
  PaymentMethod,
  PaymentRecord,
  ReceiptPayload,
} from "./fee-invoices.types.js";
import type { ListFeeInvoicesQuery } from "./fee-invoices.validator.js";

export interface GenerateInvoiceCommand {
  studentId: string | undefined;
  semester: string;
  months: number;
  rentMinorPerMonth: number;
  messMinorPerMonth?: number | undefined;
  rebateMonth?: string | undefined;
  dueDate: Date;
  description?: string | null | undefined;
}

export interface BatchResult {
  created: FeeInvoiceView[];
  skippedStudentIds: string[];
}

/**
 * Fee invoice generation. Total = rent×months + mess×months − approved
 * mess-opt-out rebates for the rebate month (summarized from the meal
 * opt-out ledger, never hand-entered). One invoice per student+semester.
 */
export class FeeInvoicesService {
  constructor(
    private readonly repository: FeeInvoicesRepository,
    private readonly students: StudentLookup,
    private readonly optOuts: MealOptOutsRepository,
    private readonly allocations?: AllocationsRepository,
    private readonly audit?: Pick<AuditService, "record">,
    private readonly now: () => Date = () => new Date(),
    private readonly payments?: FeePaymentsRepository,
  ) {}

  async generateInvoice(actor: Actor, input: GenerateInvoiceCommand): Promise<FeeInvoiceView> {
    const studentId = input.studentId ?? actor.id;
    const student = await this.students.findUserById(studentId);
    if (!student) throw notFound("Student");
    if (student.role !== "STUDENT") {
      throw validationError("Fee invoices can only be issued to student accounts");
    }
    if (!student.isActive) throw conflict("Student account is inactive");

    const existing = await this.repository.findByStudentSemester(studentId, input.semester);
    if (existing) {
      throw conflict(`Invoice ${existing.invoiceNumber} already exists for this semester`);
    }

    const rebateMinor = await this.rebateForStudent(
      studentId,
      input.rebateMonth ?? input.dueDate.toISOString().slice(0, 7),
    );
    const totals = computeInvoiceTotals({
      rentMinorPerMonth: input.rentMinorPerMonth,
      messMinorPerMonth: input.messMinorPerMonth ?? DEFAULT_MESS_MINOR_PER_MONTH,
      months: input.months,
      rebateMinor,
    });

    const sequence = (await this.repository.countByStudentSemester(studentId, input.semester)) + 1;
    const invoiceNumber = generateInvoiceNumber(input.semester, studentId, sequence);
    if (await this.repository.findByInvoiceNumber(invoiceNumber)) {
      throw conflict(`Invoice number ${invoiceNumber} already exists`);
    }

    const record = await this.repository.create({
      studentId,
      issuedById: actor.id,
      invoiceNumber,
      semester: input.semester,
      description: input.description ?? null,
      rentMinor: totals.rentMinor,
      messMinor: totals.messMinor,
      rebateMinor: totals.rebateMinor,
      dueDate: input.dueDate,
    });
    await this.recordAudit(actor.id, "CREATE", record, {
      studentId,
      semester: input.semester,
      amountMinor: record.amountMinor,
      rebateMinor: record.rebateMinor,
    });
    return this.toView(record);
  }

  /** Generates one semester invoice for every active resident, skipping existing ones. */
  async generateBatch(
    actor: Actor,
    input: Omit<GenerateInvoiceCommand, "studentId">,
  ): Promise<BatchResult> {
    if (!this.allocations) {
      throw validationError("Resident allocation lookup is unavailable");
    }
    const active = await this.allocations.list({ page: 1, limit: 10_000, status: "ACTIVE" });
    const residentIds = [...new Set(active.allocations.map((a) => a.studentId))];
    const created: FeeInvoiceView[] = [];
    const skippedStudentIds: string[] = [];
    for (const studentId of residentIds) {
      const existing = await this.repository.findByStudentSemester(studentId, input.semester);
      if (existing) {
        skippedStudentIds.push(studentId);
        continue;
      }
      created.push(await this.generateInvoice(actor, { ...input, studentId }));
    }
    return { created, skippedStudentIds };
  }

  async listInvoices(actor: Actor, query: ListFeeInvoicesQuery) {
    const studentId = actor.role === "STUDENT" ? actor.id : query.studentId;
    if (query.status) {
      // Status is derived (OVERDUE from dueDate) — filter after mapping to views.
      const { invoices } = await this.repository.list({
        page: 1,
        limit: 10_000,
        ...(studentId ? { studentId } : {}),
        ...(query.semester ? { semester: query.semester } : {}),
      });
      const filtered = invoices
        .map((i) => this.toView(i))
        .filter((i) => i.effectiveStatus === query.status);
      const start = (query.page - 1) * query.limit;
      return paginate(filtered.slice(start, start + query.limit), {
        page: query.page,
        limit: query.limit,
        total: filtered.length,
      });
    }
    const { invoices, total } = await this.repository.list({
      page: query.page,
      limit: query.limit,
      ...(studentId ? { studentId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.semester ? { semester: query.semester } : {}),
    });
    return paginate(
      invoices.map((i) => this.toView(i)),
      { page: query.page, limit: query.limit, total },
    );
  }

  /**
   * Records a payment: assesses any late fine as of the payment date,
   * rejects overpayment beyond the outstanding balance, and transitions
   * the invoice to PARTIALLY_PAID or PAID.
   */
  async recordPayment(
    actor: Actor,
    invoiceId: string,
    input: { amountMinor: number; method: PaymentMethod; reference?: string | null; paidAt?: Date },
  ): Promise<{ payment: PaymentRecord; invoice: FeeInvoiceView }> {
    if (!this.payments) throw validationError("Payment recording is not configured");
    if (input.amountMinor <= 0) throw validationError("Payment amount must be positive");
    const invoice = await this.requireInvoice(invoiceId);
    if (invoice.status === "CANCELLED") throw conflict("A cancelled invoice cannot be paid");
    if (invoice.status === "PAID") throw conflict("Invoice is already fully paid");

    const paidAt = input.paidAt ?? this.now();
    const assessedFine = assessLateFine(invoice, paidAt);
    const totalDue = invoice.amountMinor + assessedFine;
    const balanceBefore = totalDue - invoice.paidMinor;
    if (input.amountMinor > balanceBefore) {
      throw validationError(
        `Payment of ${input.amountMinor} exceeds the outstanding balance of ${balanceBefore} minor units`,
      );
    }

    const payment = await this.payments.create({
      invoiceId: invoice.id,
      studentId: invoice.studentId,
      amountMinor: input.amountMinor,
      method: input.method,
      reference: input.reference ?? null,
      paidAt,
      recordedById: actor.id,
    });
    const paidMinor = invoice.paidMinor + input.amountMinor;
    const updated = await this.repository.update(invoice.id, {
      paidMinor,
      lateFineMinor: assessedFine,
      status: paidMinor >= totalDue ? "PAID" : "PARTIALLY_PAID",
    });
    if (!updated) throw notFound("Fee invoice");
    await this.recordAudit(actor.id, "CREATE", updated, {
      studentId: invoice.studentId,
      paymentId: payment.id,
      amountMinor: input.amountMinor,
      method: input.method,
      lateFineMinor: assessedFine,
      toStatus: updated.status,
    });
    return { payment, invoice: this.toView(updated) };
  }

  async listPayments(actor: Actor, invoiceId: string): Promise<PaymentRecord[]> {
    if (!this.payments) throw validationError("Payment recording is not configured");
    const invoice = await this.requireInvoice(invoiceId);
    if (actor.role === "STUDENT" && invoice.studentId !== actor.id) {
      throw forbidden("You can only view payments on your own invoices");
    }
    return this.payments.listByInvoice(invoiceId);
  }

  /** Printable receipt payload: priced lines, payment history, balances. */
  async getReceipt(actor: Actor, invoiceId: string): Promise<ReceiptPayload> {
    if (!this.payments) throw validationError("Payment recording is not configured");
    const view = await this.getInvoice(actor, invoiceId);
    const payments = await this.payments.listByInvoice(invoiceId);
    return {
      invoiceId: view.id,
      invoiceNumber: view.invoiceNumber,
      studentId: view.studentId,
      semester: view.semester,
      dueDate: view.dueDate,
      status: view.effectiveStatus,
      lines: [
        { label: "Semester rent", amountMinor: view.rentMinor },
        { label: "Mess charges", amountMinor: view.messMinor },
        { label: "Mess-cut rebate", amountMinor: view.rebateMinor > 0 ? -view.rebateMinor : 0 },
        { label: "Late fee", amountMinor: view.lateFineMinor },
      ],
      payments,
      totalMinor: view.amountMinor + view.lateFineMinor,
      paidMinor: view.paidMinor,
      balanceMinor: view.balanceMinor,
      currency: "INR",
      generatedAt: this.now(),
    };
  }

  async getInvoice(actor: Actor, id: string): Promise<FeeInvoiceView> {
    const invoice = await this.requireInvoice(id);
    if (actor.role === "STUDENT" && invoice.studentId !== actor.id) {
      throw forbidden("You can only view your own fee invoices");
    }
    return this.toView(invoice);
  }

  async cancelInvoice(actor: Actor, id: string): Promise<FeeInvoiceView> {
    const invoice = await this.requireInvoice(id);
    if (invoice.status === "PAID") throw conflict("A paid invoice cannot be cancelled");
    if (invoice.status === "CANCELLED") throw conflict("Invoice is already cancelled");
    const updated = await this.repository.update(id, { status: "CANCELLED" });
    if (!updated) throw notFound("Fee invoice");
    await this.recordAudit(actor.id, "STATUS_CHANGE", updated, {
      studentId: invoice.studentId,
      toStatus: "CANCELLED",
    });
    return this.toView(updated);
  }

  private async rebateForStudent(studentId: string, rebateMonth: string): Promise<number> {
    const { from, toExclusive } = monthRange(rebateMonth);
    const entries = await this.optOuts.listByStudentInRange(studentId, from, toExclusive);
    return summarizeRebate(studentId, rebateMonth, entries).totalRebateMinor;
  }

  async requireInvoice(id: string): Promise<FeeInvoiceRecord> {
    const invoice = await this.repository.findById(id);
    if (!invoice) throw notFound("Fee invoice");
    return invoice;
  }

  protected toView(invoice: FeeInvoiceRecord): FeeInvoiceView {
    const eff = effectiveStatus(invoice, this.now());
    const assessedFine =
      invoice.status === "PAID" || invoice.status === "CANCELLED"
        ? invoice.lateFineMinor
        : assessLateFine(invoice, this.now());
    return {
      ...invoice,
      lateFineMinor: assessedFine,
      status: eff,
      effectiveStatus: eff,
      balanceMinor: invoice.amountMinor + assessedFine - invoice.paidMinor,
    };
  }

  protected async recordAudit(
    actorId: string,
    action: "CREATE" | "STATUS_CHANGE",
    invoice: FeeInvoiceRecord,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    if (!this.audit) return;
    try {
      await this.audit.record({
        actorId,
        action,
        entity: "FeeInvoice",
        entityId: invoice.id,
        metadata,
      });
    } catch (error) {
      console.error("Failed to write fee invoice audit entry", error);
    }
  }
}
