import { toCsv } from "./csv.js";
import type {
  ComplaintRecord,
  ComplaintsExportFilter,
  ComplaintsExportSource,
  UserRecord,
  UsersExportSource,
} from "./exports.types.js";

const PAGE_LIMIT = 100;

const USER_HEADERS = ["id", "email", "fullName", "phone", "role", "isActive", "avatarFileId"];
const COMPLAINT_HEADERS = [
  "id",
  "studentId",
  "category",
  "title",
  "description",
  "status",
  "priority",
  "assignedToId",
  "slaDueAt",
  "resolutionNotes",
  "createdAt",
  "updatedAt",
];

/**
 * CSV exports for staff reporting. Rows are drained page-by-page through the
 * normal repository ports and projected onto an explicit column allow-list —
 * secrets (password hashes, TOTP material) can never leak into an export.
 */
export class ExportsService {
  constructor(
    private readonly users: UsersExportSource,
    private readonly complaints: ComplaintsExportSource,
  ) {}

  async exportUsersCsv(): Promise<string> {
    const users = await this.drainUsers();
    return toCsv(
      USER_HEADERS,
      users.map((u) => [
        u.id,
        u.email,
        u.fullName,
        u.phone ?? "",
        u.role,
        u.isActive,
        u.avatarFileId ?? "",
      ]),
    );
  }

  async exportComplaintsCsv(filter: ComplaintsExportFilter = {}): Promise<string> {
    const complaints = await this.drainComplaints(filter);
    return toCsv(
      COMPLAINT_HEADERS,
      complaints.map((c) => [
        c.id,
        c.studentId,
        c.category,
        c.title,
        c.description,
        c.status,
        c.priority,
        c.assignedToId ?? "",
        c.slaDueAt ?? "",
        c.resolutionNotes ?? "",
        c.createdAt,
        c.updatedAt,
      ]),
    );
  }

  private async drainUsers(): Promise<UserRecord[]> {
    const collected: UserRecord[] = [];
    let page = 1;
    for (;;) {
      const result = await this.users.listUsers({ page, limit: PAGE_LIMIT });
      collected.push(...result.users);
      if (result.users.length === 0 || collected.length >= result.total) break;
      page += 1;
    }
    return collected;
  }

  private async drainComplaints(filter: ComplaintsExportFilter): Promise<ComplaintRecord[]> {
    const collected: ComplaintRecord[] = [];
    let page = 1;
    for (;;) {
      const result = await this.complaints.list({
        page,
        limit: PAGE_LIMIT,
        ...(filter.status !== undefined ? { status: filter.status } : {}),
        ...(filter.category !== undefined ? { category: filter.category } : {}),
        ...(filter.priority !== undefined ? { priority: filter.priority } : {}),
      });
      collected.push(...result.complaints);
      if (result.complaints.length === 0 || collected.length >= result.total) break;
      page += 1;
    }
    return collected;
  }
}
