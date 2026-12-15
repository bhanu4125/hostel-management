import type { Request, Response } from "express";
import { success } from "@hms/shared";
import type { BlocksService } from "./blocks.service.js";
import type {
  CreateBlockInput,
  CreateFloorInput,
  ListBlocksQuery,
  ListFloorsQuery,
  UpdateBlockInput,
  UpdateFloorInput,
} from "./blocks.validator.js";

export class BlocksController {
  constructor(private readonly service: BlocksService) {}

  createBlock = async (req: Request, res: Response): Promise<void> => {
    const block = await this.service.createBlock(req.body as CreateBlockInput);
    res.status(201).json(success(block));
  };

  listBlocks = async (req: Request, res: Response): Promise<void> => {
    const result = await this.service.listBlocks(req.query as unknown as ListBlocksQuery);
    res.status(200).json(result);
  };

  getBlock = async (req: Request, res: Response): Promise<void> => {
    const block = await this.service.getBlock(req.params["id"] ?? "");
    res.status(200).json(success(block));
  };

  updateBlock = async (req: Request, res: Response): Promise<void> => {
    const block = await this.service.updateBlock(
      req.params["id"] ?? "",
      req.body as UpdateBlockInput,
    );
    res.status(200).json(success(block));
  };

  deactivateBlock = async (req: Request, res: Response): Promise<void> => {
    const block = await this.service.deactivateBlock(req.params["id"] ?? "");
    res.status(200).json(success(block));
  };

  createFloor = async (req: Request, res: Response): Promise<void> => {
    const floor = await this.service.createFloor(
      req.params["blockId"] ?? "",
      req.body as CreateFloorInput,
    );
    res.status(201).json(success(floor));
  };

  listFloors = async (req: Request, res: Response): Promise<void> => {
    const result = await this.service.listFloors(
      req.params["blockId"] ?? "",
      req.query as unknown as ListFloorsQuery,
    );
    res.status(200).json(result);
  };

  getFloor = async (req: Request, res: Response): Promise<void> => {
    const floor = await this.service.getFloor(req.params["id"] ?? "");
    res.status(200).json(success(floor));
  };

  updateFloor = async (req: Request, res: Response): Promise<void> => {
    const floor = await this.service.updateFloor(
      req.params["id"] ?? "",
      req.body as UpdateFloorInput,
    );
    res.status(200).json(success(floor));
  };

  deactivateFloor = async (req: Request, res: Response): Promise<void> => {
    const floor = await this.service.deactivateFloor(req.params["id"] ?? "");
    res.status(200).json(success(floor));
  };
}
