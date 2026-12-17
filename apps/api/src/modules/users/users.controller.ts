import type { Request, Response } from "express";
import { success } from "@hms/shared";
import { unauthorized, validationError } from "../../common/errors.js";
import { parseCsvRows } from "../exports/csv.js";
import type { UsersService } from "./users.service.js";
import type {
  AssignRoleInput,
  CreateUserInput,
  ListUsersQuery,
  SetUserStatusInput,
  UpdateUserInput,
} from "./users.validator.js";

export class UsersController {
  constructor(private readonly service: UsersService) {}

  createUser = async (req: Request, res: Response): Promise<void> => {
    const user = await this.service.createUser(req.body as CreateUserInput);
    res.status(201).json(success(user));
  };

  importUsers = async (req: Request, res: Response): Promise<void> => {
    const file = (
      req as Request & {
        file?: { originalname: string; mimetype: string; buffer: Buffer };
      }
    ).file;
    if (!file) throw validationError('A CSV file upload named "file" is required');
    let rows: Array<Record<string, string>>;
    try {
      rows = parseCsvRows(file.buffer.toString("utf8"));
    } catch {
      throw validationError("The uploaded file is not valid CSV");
    }
    res.status(200).json(success(await this.service.importUsers(rows)));
  };

  listUsers = async (req: Request, res: Response): Promise<void> => {
    const result = await this.service.listUsers(req.query as unknown as ListUsersQuery);
    res.status(200).json(result);
  };

  getUser = async (req: Request, res: Response): Promise<void> => {
    const user = await this.service.getUser(req.params["id"] ?? "");
    res.status(200).json(success(user));
  };

  exportMyData = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw unauthorized();
    res.status(200).json(success(await this.service.exportMyData(req.user.id)));
  };

  eraseMyAccount = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw unauthorized();
    const user = await this.service.eraseAccount(
      { id: req.user.id, role: req.user.role },
      req.user.id,
    );
    res.status(200).json(success(user));
  };

  eraseUser = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw unauthorized();
    const user = await this.service.eraseAccount(
      { id: req.user.id, role: req.user.role },
      req.params["id"] ?? "",
    );
    res.status(200).json(success(user));
  };

  updateOwnProfile = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw unauthorized();
    const user = await this.service.updateProfile(req.user.id, req.body as UpdateUserInput);
    res.status(200).json(success(user));
  };

  updateUser = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw unauthorized();
    const user = await this.service.updateProfile(
      req.params["id"] ?? "",
      req.body as UpdateUserInput,
    );
    res.status(200).json(success(user));
  };

  assignRole = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw unauthorized();
    const { role } = req.body as AssignRoleInput;
    const user = await this.service.assignRole(req.user.id, req.params["id"] ?? "", role);
    res.status(200).json(success(user));
  };

  setStatus = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw unauthorized();
    const { isActive } = req.body as SetUserStatusInput;
    const user = await this.service.setActive(req.user.id, req.params["id"] ?? "", isActive);
    res.status(200).json(success(user));
  };
}
