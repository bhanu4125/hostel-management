import { randomUUID } from "node:crypto";
import { paginate, type Role } from "@hms/shared";
import { toAdminUserView, type AdminUserView, type UserRecord } from "./users.types.js";
import { hashPassword } from "../auth/auth.security.js";
import { conflict, forbidden, notFound } from "../../common/errors.js";
import type {
  ComplaintListQuery,
  ComplaintListResult,
  ComplaintRecord,
} from "../complaints/complaints.types.js";
import type { NotificationRecord } from "../notifications/notifications.types.js";
import type { StoredFileRecord } from "../files/files.types.js";
import type { UsersRepository } from "./users.repository.js";
import type { CreateUserInput, ListUsersQuery, UpdateUserInput } from "./users.validator.js";

/** Optional cross-module read sources for the personal-data export bundle. */
export interface StudentDataSources {
  complaints?: {
    list(query: ComplaintListQuery): Promise<ComplaintListResult>;
  };
  notifications?: {
    listByUser(
      userId: string,
      query: { page: number; limit: number },
    ): Promise<{ notifications: NotificationRecord[]; total: number }>;
  };
  files?: {
    listByOwner(
      userId: string,
      page: number,
      limit: number,
    ): Promise<{ files: StoredFileRecord[]; total: number }>;
  };
}

export interface StudentDataExport {
  exportedAt: string;
  profile: AdminUserView;
  complaints: ComplaintRecord[];
  notifications: NotificationRecord[];
  files: Array<Omit<StoredFileRecord, "storageKey" | "ownerId">>;
}

const EXPORT_PAGE_LIMIT = 100;

/**
 * User administration: admin provisioning of any role, filtered listing,
 * profile updates, role assignment and activation lifecycle.
 *
 * Safety invariants enforced here (not just in routes):
 *  - nobody can change their own role or deactivate themselves;
 *  - the last active ADMIN can neither be demoted nor deactivated,
 *    so the system can never be left without an administrator.
 */
export class UsersService {
  constructor(
    private readonly repository: UsersRepository,
    private readonly dataSources: StudentDataSources = {},
  ) {}

  async createUser(input: CreateUserInput): Promise<AdminUserView> {
    const existing = await this.repository.findUserByEmail(input.email);
    if (existing) {
      throw conflict("An account with this email already exists");
    }
    const user = await this.repository.createUser({
      fullName: input.fullName,
      email: input.email,
      passwordHash: hashPassword(input.password),
      phone: input.phone ?? null,
      gender: input.gender,
      role: input.role,
    });
    return toAdminUserView(user);
  }

  async listUsers(query: ListUsersQuery) {
    const { users, total } = await this.repository.listUsers({
      page: query.page,
      limit: query.limit,
      ...(query.search ? { search: query.search } : {}),
      ...(query.role ? { role: query.role } : {}),
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
    });
    return paginate(
      users.map((user) => toAdminUserView(user)),
      { page: query.page, limit: query.limit, total },
    );
  }

  async getUser(id: string): Promise<AdminUserView> {
    return toAdminUserView(await this.requireUser(id));
  }

  async updateProfile(userId: string, input: UpdateUserInput): Promise<AdminUserView> {
    const updated = await this.repository.updateUser(userId, {
      ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.gender !== undefined ? { gender: input.gender } : {}),
    });
    if (!updated) throw notFound("User");
    return toAdminUserView(updated);
  }

  async assignRole(actorId: string, targetId: string, role: Role): Promise<AdminUserView> {
    if (actorId === targetId) {
      throw forbidden("You cannot change your own role");
    }
    const target = await this.requireUser(targetId);
    if (target.role === "ADMIN" && target.isActive && role !== "ADMIN") {
      await this.assertNotLastActiveAdmin(target);
    }
    const updated = await this.repository.updateUserRole(targetId, role);
    if (!updated) throw notFound("User");
    return toAdminUserView(updated);
  }

  async setActive(actorId: string, targetId: string, isActive: boolean): Promise<AdminUserView> {
    if (actorId === targetId) {
      throw forbidden("You cannot change your own account status");
    }
    const target = await this.requireUser(targetId);
    if (!isActive && target.role === "ADMIN" && target.isActive) {
      await this.assertNotLastActiveAdmin(target);
    }
    const updated = await this.repository.updateUser(targetId, { isActive });
    if (!updated) throw notFound("User");
    return toAdminUserView(updated);
  }

  /**
   * Personal-data export (privacy right of access): the caller's profile
   * plus their complaints, notifications and file metadata — never secrets,
   * never storage keys, never anyone else's records.
   */
  async exportMyData(userId: string): Promise<StudentDataExport> {
    const user = await this.requireUser(userId);

    const complaints: ComplaintRecord[] = [];
    if (this.dataSources.complaints) {
      let page = 1;
      for (;;) {
        const result = await this.dataSources.complaints.list({
          page,
          limit: EXPORT_PAGE_LIMIT,
          studentId: userId,
        });
        complaints.push(...result.complaints);
        if (result.complaints.length === 0 || complaints.length >= result.total) break;
        page += 1;
      }
    }

    const notifications: NotificationRecord[] = [];
    if (this.dataSources.notifications) {
      let page = 1;
      for (;;) {
        const result = await this.dataSources.notifications.listByUser(userId, {
          page,
          limit: EXPORT_PAGE_LIMIT,
        });
        notifications.push(...result.notifications);
        if (result.notifications.length === 0 || notifications.length >= result.total) break;
        page += 1;
      }
    }

    const files: StudentDataExport["files"] = [];
    if (this.dataSources.files) {
      let page = 1;
      for (;;) {
        const result = await this.dataSources.files.listByOwner(userId, page, EXPORT_PAGE_LIMIT);
        files.push(
          ...result.files.map((f) => ({
            id: f.id,
            filename: f.filename,
            mimeType: f.mimeType,
            size: f.size,
            entityType: f.entityType,
            entityId: f.entityId,
            createdAt: f.createdAt,
          })),
        );
        if (result.files.length === 0 || files.length >= result.total) break;
        page += 1;
      }
    }

    return {
      exportedAt: new Date().toISOString(),
      profile: toAdminUserView(user),
      complaints,
      notifications,
      files,
    };
  }

  /**
   * Account erasure (privacy right to be forgotten): self-service or admin.
   * The row is anonymized in place (contact details, credentials, TOTP and
   * avatar link removed, account deactivated) so relational history stays
   * referentially intact while the person disappears from the system. The
   * last active admin can never be erased.
   */
  async eraseAccount(
    actor: { id: string; role: string },
    targetId: string,
  ): Promise<AdminUserView> {
    if (actor.id !== targetId && actor.role !== "ADMIN") {
      throw forbidden("You can only erase your own account");
    }
    const target = await this.requireUser(targetId);
    if (target.role === "ADMIN" && target.isActive) {
      await this.assertNotLastActiveAdmin(target);
    }
    const updated = await this.repository.anonymizeUser(targetId, {
      email: `erased-${target.id}@deleted.local`,
      fullName: "Erased User",
      passwordHash: hashPassword(randomUUID()),
    });
    if (!updated) throw notFound("User");
    return toAdminUserView(updated);
  }

  private async requireUser(id: string): Promise<UserRecord> {
    const user = await this.repository.findUserById(id);
    if (!user) {
      throw notFound("User");
    }
    return user;
  }

  private async assertNotLastActiveAdmin(target: UserRecord): Promise<void> {
    const otherAdmins = await this.repository.countActiveAdmins(target.id);
    if (otherAdmins === 0) {
      throw forbidden("The last active administrator cannot be demoted or deactivated");
    }
  }
}
