import { paginate, type Role } from "@hms/shared";
import { toPublicUser, type PublicUser } from "../auth/auth.types.js";
import { hashPassword } from "../auth/auth.security.js";
import { conflict, forbidden, notFound } from "../../common/errors.js";
import type { UsersRepository } from "./users.repository.js";
import type {
  CreateUserInput,
  ListUsersQuery,
  UpdateUserInput,
} from "./users.validator.js";
import type { UserRecord } from "./users.types.js";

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
  constructor(private readonly repository: UsersRepository) {}

  async createUser(input: CreateUserInput): Promise<PublicUser> {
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
    return toPublicUser(user);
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
      users.map((user) => toPublicUser(user)),
      { page: query.page, limit: query.limit, total },
    );
  }

  async getUser(id: string): Promise<PublicUser> {
    return toPublicUser(await this.requireUser(id));
  }

  async updateProfile(userId: string, input: UpdateUserInput): Promise<PublicUser> {
    const updated = await this.repository.updateUser(userId, {
      ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.gender !== undefined ? { gender: input.gender } : {}),
    });
    if (!updated) throw notFound("User");
    return toPublicUser(updated);
  }

  async assignRole(
    actorId: string,
    targetId: string,
    role: Role,
  ): Promise<PublicUser> {
    if (actorId === targetId) {
      throw forbidden("You cannot change your own role");
    }
    const target = await this.requireUser(targetId);
    if (target.role === "ADMIN" && target.isActive && role !== "ADMIN") {
      await this.assertNotLastActiveAdmin(target);
    }
    const updated = await this.repository.updateUserRole(targetId, role);
    if (!updated) throw notFound("User");
    return toPublicUser(updated);
  }

  async setActive(actorId: string, targetId: string, isActive: boolean): Promise<PublicUser> {
    if (actorId === targetId) {
      throw forbidden("You cannot change your own account status");
    }
    const target = await this.requireUser(targetId);
    if (!isActive && target.role === "ADMIN" && target.isActive) {
      await this.assertNotLastActiveAdmin(target);
    }
    const updated = await this.repository.updateUser(targetId, { isActive });
    if (!updated) throw notFound("User");
    return toPublicUser(updated);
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
