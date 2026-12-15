import type { Request, Response } from "express";
import { success } from "@hms/shared";
import type { RoomsService } from "./rooms.service.js";
import type {
  CreateBedInput,
  CreateRoomInput,
  ListBedsQuery,
  ListRoomsQuery,
  SetBedStatusInput,
  SetMaintenanceInput,
  UpdateBedInput,
  UpdateRoomInput,
} from "./rooms.validator.js";

export class RoomsController {
  constructor(private readonly service: RoomsService) {}

  createRoom = async (req: Request, res: Response): Promise<void> => {
    const room = await this.service.createRoom(req.body as CreateRoomInput);
    res.status(201).json(success(room));
  };

  listRooms = async (req: Request, res: Response): Promise<void> => {
    const result = await this.service.listRooms(req.query as unknown as ListRoomsQuery);
    res.status(200).json(result);
  };

  getRoom = async (req: Request, res: Response): Promise<void> => {
    res.status(200).json(success(await this.service.getRoom(req.params["id"] ?? "")));
  };

  updateRoom = async (req: Request, res: Response): Promise<void> => {
    const room = await this.service.updateRoom(req.params["id"] ?? "", req.body as UpdateRoomInput);
    res.status(200).json(success(room));
  };

  deactivateRoom = async (req: Request, res: Response): Promise<void> => {
    res.status(200).json(success(await this.service.deactivateRoom(req.params["id"] ?? "")));
  };

  createBed = async (req: Request, res: Response): Promise<void> => {
    const bed = await this.service.createBed(
      req.params["roomId"] ?? "",
      req.body as CreateBedInput,
    );
    res.status(201).json(success(bed));
  };

  listBeds = async (req: Request, res: Response): Promise<void> => {
    const result = await this.service.listBeds(
      req.params["roomId"] ?? "",
      req.query as unknown as ListBedsQuery,
    );
    res.status(200).json(result);
  };

  getBed = async (req: Request, res: Response): Promise<void> => {
    res.status(200).json(success(await this.service.getBed(req.params["id"] ?? "")));
  };

  updateBed = async (req: Request, res: Response): Promise<void> => {
    const bed = await this.service.updateBed(req.params["id"] ?? "", req.body as UpdateBedInput);
    res.status(200).json(success(bed));
  };

  deactivateBed = async (req: Request, res: Response): Promise<void> => {
    res.status(200).json(success(await this.service.deactivateBed(req.params["id"] ?? "")));
  };

  setMaintenance = async (req: Request, res: Response): Promise<void> => {
    const bed = await this.service.setMaintenance(
      req.params["id"] ?? "",
      req.body as SetMaintenanceInput,
    );
    res.status(200).json(success(bed));
  };

  setBedStatus = async (req: Request, res: Response): Promise<void> => {
    const bed = await this.service.setBedStatus(
      req.params["id"] ?? "",
      req.body as SetBedStatusInput,
    );
    res.status(200).json(success(bed));
  };
}
