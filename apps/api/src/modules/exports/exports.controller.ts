import type { Request, Response } from "express";
import type { ExportsService } from "./exports.service.js";
import type { ExportComplaintsQuery } from "./exports.validator.js";

export class ExportsController {
  constructor(private readonly service: ExportsService) {}

  private sendCsv(res: Response, filename: string, csv: string): void {
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.status(200).send(csv);
  }

  exportUsers = async (_req: Request, res: Response): Promise<void> => {
    this.sendCsv(res, "users-export.csv", await this.service.exportUsersCsv());
  };

  exportComplaints = async (req: Request, res: Response): Promise<void> => {
    const query = req.query as unknown as ExportComplaintsQuery;
    const csv = await this.service.exportComplaintsCsv({
      status: query.status,
      category: query.category,
      priority: query.priority,
    });
    this.sendCsv(res, "complaints-export.csv", csv);
  };
}
