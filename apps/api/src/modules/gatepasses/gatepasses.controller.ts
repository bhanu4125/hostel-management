import type { Request, Response } from "express";
import { success } from "@hms/shared";
import { AppError, unauthorized } from "../../common/errors.js";
import type { CurfewService } from "./gatepasses.curfew-service.js";
import type { GatePassesService } from "./gatepasses.service.js";
import type { Actor } from "./gatepasses.types.js";
import type {
  ApproveGatePassInput,
  CreateGatePassInput,
  CurfewAlertsQuery,
  ListGatePassesQuery,
  RejectGatePassInput,
  VerifyGatePassTokenInput,
} from "./gatepasses.validator.js";

export class GatePassesController {
  constructor(
    private readonly service: GatePassesService,
    private readonly curfew?: CurfewService,
  ) {}

  protected actor(req: Request): Actor {
    if (!req.user) throw unauthorized();
    return { id: req.user.id, role: req.user.role };
  }

  createPass = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as CreateGatePassInput & { studentId?: string };
    const pass = await this.service.createPass(this.actor(req), {
      studentId: body.studentId ?? this.actor(req).id,
      type: body.type,
      reason: body.reason,
      destination: body.destination ?? null,
      exitAt: new Date(body.exitAt),
      expectedReturnAt: new Date(body.expectedReturnAt),
    });
    res.status(201).json(success(pass));
  };

  listPasses = async (req: Request, res: Response): Promise<void> => {
    const result = await this.service.listPasses(
      this.actor(req),
      req.query as unknown as ListGatePassesQuery,
    );
    res.status(200).json(result);
  };

  getPass = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.getPass(this.actor(req), req.params["id"] ?? "")));
  };

  approvePass = async (req: Request, res: Response): Promise<void> => {
    const { remarks } = (req.body ?? {}) as ApproveGatePassInput;
    res
      .status(200)
      .json(
        success(
          await this.service.approvePass(this.actor(req), req.params["id"] ?? "", remarks ?? null),
        ),
      );
  };

  rejectPass = async (req: Request, res: Response): Promise<void> => {
    const { reason } = req.body as RejectGatePassInput;
    res
      .status(200)
      .json(
        success(await this.service.rejectPass(this.actor(req), req.params["id"] ?? "", reason)),
      );
  };

  issueQrToken = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.issueQrToken(this.actor(req), req.params["id"] ?? "")));
  };

  previewByToken = async (req: Request, res: Response): Promise<void> => {
    const { token } = req.body as VerifyGatePassTokenInput;
    res.status(200).json(success(await this.service.previewByToken(token)));
  };

  checkoutByToken = async (req: Request, res: Response): Promise<void> => {
    const { token } = req.body as VerifyGatePassTokenInput;
    res.status(200).json(success(await this.service.checkoutByToken(this.actor(req), token)));
  };

  checkinByToken = async (req: Request, res: Response): Promise<void> => {
    const { token } = req.body as VerifyGatePassTokenInput;
    res.status(200).json(success(await this.service.checkinByToken(this.actor(req), token)));
  };

  getActiveAlerts = async (req: Request, res: Response): Promise<void> => {
    if (!this.curfew) {
      throw new AppError(500, "CURFEW_NOT_CONFIGURED", "Curfew alerts are not configured");
    }
    const query = req.query as unknown as CurfewAlertsQuery;
    const result = await this.curfew.getActiveAlerts(this.actor(req), {
      ...(query.graceMinutes !== undefined ? { graceMinutes: query.graceMinutes } : {}),
      ...(query.windowHours !== undefined ? { lateWindowHours: query.windowHours } : {}),
    });
    res.status(200).json(success(result));
  };

  cancelPass = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.cancelPass(this.actor(req), req.params["id"] ?? "")));
  };
}
