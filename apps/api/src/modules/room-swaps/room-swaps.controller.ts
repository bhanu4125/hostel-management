import type { Request, Response } from "express";
import { success } from "@hms/shared";
import { unauthorized } from "../../common/errors.js";
import type { RoomSwapsService } from "./room-swaps.service.js";
import type {
  ListRoomSwapsQuery,
  RejectRoomSwapInput,
  SubmitRoomSwapInput,
} from "./room-swaps.validator.js";

export class RoomSwapsController {
  constructor(private readonly service: RoomSwapsService) {}

  private actor(req: Request): { id: string; role: string } {
    if (!req.user) throw unauthorized();
    return { id: req.user.id, role: req.user.role };
  }

  submit = async (req: Request, res: Response): Promise<void> => {
    const swap = await this.service.submit(this.actor(req), req.body as SubmitRoomSwapInput);
    res.status(201).json(success(swap));
  };

  listSwaps = async (req: Request, res: Response): Promise<void> => {
    const result = await this.service.listSwaps(
      this.actor(req),
      req.query as unknown as ListRoomSwapsQuery,
    );
    res.status(200).json(result);
  };

  getSwap = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.getSwap(this.actor(req), req.params["id"] ?? "")));
  };

  accept = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.accept(this.actor(req), req.params["id"] ?? "")));
  };

  approve = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.approve(this.actor(req), req.params["id"] ?? "")));
  };

  reject = async (req: Request, res: Response): Promise<void> => {
    const { reason } = req.body as RejectRoomSwapInput;
    res
      .status(200)
      .json(success(await this.service.reject(this.actor(req), req.params["id"] ?? "", reason)));
  };

  cancel = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.cancel(this.actor(req), req.params["id"] ?? "")));
  };
}
