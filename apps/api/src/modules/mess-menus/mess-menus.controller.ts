import type { Request, Response } from "express";
import { success } from "@hms/shared";
import { unauthorized } from "../../common/errors.js";
import type { MessMenusService } from "./mess-menus.service.js";
import type {
  CreateMessMenuInput,
  DayMenuQuery,
  ListMessMenusQuery,
  UpdateMessMenuInput,
  WeeklyMenuQuery,
} from "./mess-menus.validator.js";

function toDate(value: string | null | undefined): Date | null {
  return value ? new Date(`${value}T00:00:00.000Z`) : null;
}

export class MessMenusController {
  constructor(private readonly service: MessMenusService) {}

  private actor(req: Request): { id: string; role: string } {
    if (!req.user) throw unauthorized();
    return { id: req.user.id, role: req.user.role };
  }

  createMenu = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as CreateMessMenuInput;
    const menu = await this.service.createMenu(this.actor(req), {
      dayOfWeek: body.dayOfWeek ?? toDate(body.specialDate)?.getUTCDay() ?? 0,
      mealType: body.mealType,
      specialDate: toDate(body.specialDate),
      items: body.items,
      effectiveFrom: toDate(body.effectiveFrom),
      effectiveTo: toDate(body.effectiveTo),
    });
    res.status(201).json(success(menu));
  };

  listMenus = async (req: Request, res: Response): Promise<void> => {
    const result = await this.service.listMenus(req.query as unknown as ListMessMenusQuery);
    res.status(200).json(result);
  };

  getMenu = async (req: Request, res: Response): Promise<void> => {
    res.status(200).json(success(await this.service.getMenu(req.params["id"] ?? "")));
  };

  updateMenu = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as UpdateMessMenuInput;
    const updated = await this.service.updateMenu(this.actor(req), req.params["id"] ?? "", {
      ...(body.dayOfWeek !== undefined ? { dayOfWeek: body.dayOfWeek } : {}),
      ...(body.mealType !== undefined ? { mealType: body.mealType } : {}),
      ...(body.specialDate !== undefined ? { specialDate: toDate(body.specialDate) } : {}),
      ...(body.items !== undefined ? { items: body.items } : {}),
      ...(body.effectiveFrom !== undefined ? { effectiveFrom: toDate(body.effectiveFrom) } : {}),
      ...(body.effectiveTo !== undefined ? { effectiveTo: toDate(body.effectiveTo) } : {}),
      ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
    });
    res.status(200).json(success(updated));
  };

  deactivateMenu = async (req: Request, res: Response): Promise<void> => {
    res
      .status(200)
      .json(success(await this.service.deactivateMenu(this.actor(req), req.params["id"] ?? "")));
  };

  getDayMenu = async (req: Request, res: Response): Promise<void> => {
    const { date } = req.query as unknown as DayMenuQuery;
    res.status(200).json(success(await this.service.getDayMenu(date)));
  };

  getWeeklyMenu = async (req: Request, res: Response): Promise<void> => {
    const { weekStart } = req.query as unknown as WeeklyMenuQuery;
    res.status(200).json(success(await this.service.getWeeklyMenu(weekStart)));
  };
}
