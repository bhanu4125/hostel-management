import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import type { Role } from "@hms/shared";
import type {
  CreateUserInput,
  UpdateUserInput,
  UserListQuery,
  UserListResult,
  UserRecord,
} from "./users.types.js";

/**
 * Persistence port for user administration. Mirrors the auth repository's
 * shape so both modules share adapters' conventions; the Prisma adapter
 * additionally supports filtered, paginated listing.
 */
export interface UsersRepository {
  createUser(input: CreateUserInput): Promise<UserRecord>;
  findUserById(id: string): Promise<UserRecord | null>;
  findUserByEmail(email: string): Promise<UserRecord | null>;
  listUsers(query: UserListQuery): Promise<UserListResult>;
  updateUser(id: string, patch: UpdateUserInput): Promise<UserRecord | null>;
  updateUserRole(id: string, role: Role): Promise<UserRecord | null>;
  countActiveAdmins(excludingUserId?: string): Promise<number>;
  getAvatarFileId(userId: string): Promise<string | null>;
  setAvatarFileId(userId: string, fileId: string | null): Promise<void>;
  anonymizeUser(
    id: string,
    replacement: { email: string; fullName: string; passwordHash: string },
  ): Promise<UserRecord | null>;
}

function matchesSearch(user: UserRecord, search: string): boolean {
  const needle = search.toLowerCase();
  return user.fullName.toLowerCase().includes(needle) || user.email.toLowerCase().includes(needle);
}

export class InMemoryUsersRepository implements UsersRepository {
  /** Injectable so tests can share one store with the auth adapter. */
  constructor(private readonly users: Map<string, UserRecord> = new Map()) {}

  async createUser(input: CreateUserInput): Promise<UserRecord> {
    const user: UserRecord = {
      id: randomUUID(),
      email: input.email,
      fullName: input.fullName,
      passwordHash: input.passwordHash,
      phone: input.phone,
      role: input.role,
      roleId: `in-memory-role-${input.role.toLowerCase()}`,
      isActive: true,
      totpSecret: null,
      totpEnabled: false,
      avatarFileId: null,
    };
    this.users.set(user.id, user);
    return { ...user };
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const user = this.users.get(id);
    return user ? { ...user } : null;
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    for (const user of this.users.values()) {
      if (user.email === email) return { ...user };
    }
    return null;
  }

  async listUsers(query: UserListQuery): Promise<UserListResult> {
    let filtered = [...this.users.values()];
    if (query.search) {
      filtered = filtered.filter((user) => matchesSearch(user, query.search ?? ""));
    }
    if (query.role) {
      filtered = filtered.filter((user) => user.role === query.role);
    }
    if (query.isActive !== undefined) {
      filtered = filtered.filter((user) => user.isActive === query.isActive);
    }
    const start = (query.page - 1) * query.limit;
    return {
      users: filtered.slice(start, start + query.limit).map((user) => ({ ...user })),
      total: filtered.length,
    };
  }

  async updateUser(id: string, patch: UpdateUserInput): Promise<UserRecord | null> {
    const user = this.users.get(id);
    if (!user) return null;
    if (patch.fullName !== undefined) user.fullName = patch.fullName;
    if (patch.phone !== undefined) user.phone = patch.phone;
    if (patch.gender !== undefined) {
      // Gender is not part of the shared UserRecord projection beyond the
      // Prisma schema; the in-memory adapter accepts and ignores it.
    }
    if (patch.isActive !== undefined) user.isActive = patch.isActive;
    return { ...user };
  }

  async updateUserRole(id: string, role: Role): Promise<UserRecord | null> {
    const user = this.users.get(id);
    if (!user) return null;
    user.role = role;
    user.roleId = `in-memory-role-${role.toLowerCase()}`;
    return { ...user };
  }

  async countActiveAdmins(excludingUserId?: string): Promise<number> {
    return [...this.users.values()].filter(
      (user) => user.role === "ADMIN" && user.isActive && user.id !== excludingUserId,
    ).length;
  }

  async getAvatarFileId(userId: string): Promise<string | null> {
    return this.users.get(userId)?.avatarFileId ?? null;
  }

  async setAvatarFileId(userId: string, fileId: string | null): Promise<void> {
    const user = this.users.get(userId);
    if (user) user.avatarFileId = fileId;
  }

  async anonymizeUser(
    id: string,
    replacement: { email: string; fullName: string; passwordHash: string },
  ): Promise<UserRecord | null> {
    const user = this.users.get(id);
    if (!user) return null;
    user.email = replacement.email;
    user.fullName = replacement.fullName;
    user.passwordHash = replacement.passwordHash;
    user.phone = null;
    user.totpSecret = null;
    user.totpEnabled = false;
    user.avatarFileId = null;
    user.isActive = false;
    return { ...user };
  }
}

function toUserRecord(user: {
  id: string;
  email: string;
  fullName: string;
  passwordHash: string;
  phone: string | null;
  roleId: string;
  isActive: boolean;
  totpSecret: string | null;
  totpEnabled: boolean;
  avatarFileId: string | null;
  role: { name: Role };
}): UserRecord {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    passwordHash: user.passwordHash,
    phone: user.phone,
    role: user.role.name,
    roleId: user.roleId,
    isActive: user.isActive,
    totpSecret: user.totpSecret,
    totpEnabled: user.totpEnabled,
    avatarFileId: user.avatarFileId,
  };
}

export class PrismaUsersRepository implements UsersRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createUser(input: CreateUserInput): Promise<UserRecord> {
    const role = await this.prisma.role.findUnique({ where: { name: input.role } });
    if (!role) {
      throw new Error(`Role ${input.role} is not seeded; run pnpm db:seed`);
    }
    const user = await this.prisma.user.create({
      data: {
        email: input.email,
        fullName: input.fullName,
        passwordHash: input.passwordHash,
        phone: input.phone,
        gender: input.gender,
        roleId: role.id,
      },
      include: { role: true },
    });
    return toUserRecord(user);
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { role: true },
    });
    return user ? toUserRecord(user) : null;
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { role: true },
    });
    return user ? toUserRecord(user) : null;
  }

  async listUsers(query: UserListQuery): Promise<UserListResult> {
    const where: Prisma.UserWhereInput = {};
    if (query.role) where.role = { name: query.role };
    if (query.isActive !== undefined) where.isActive = query.isActive;
    if (query.search) {
      where.OR = [
        { fullName: { contains: query.search, mode: "insensitive" } },
        { email: { contains: query.search, mode: "insensitive" } },
      ];
    }
    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        include: { role: true },
        orderBy: { createdAt: "asc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.user.count({ where }),
    ]);
    return { users: users.map(toUserRecord), total };
  }

  async updateUser(id: string, patch: UpdateUserInput): Promise<UserRecord | null> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) return null;
    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        ...(patch.fullName !== undefined ? { fullName: patch.fullName } : {}),
        ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
        ...(patch.gender !== undefined ? { gender: patch.gender } : {}),
        ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
      },
      include: { role: true },
    });
    return toUserRecord(updated);
  }

  async updateUserRole(id: string, role: Role): Promise<UserRecord | null> {
    const roleRecord = await this.prisma.role.findUnique({ where: { name: role } });
    if (!roleRecord) {
      throw new Error(`Role ${role} is not seeded; run pnpm db:seed`);
    }
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) return null;
    const updated = await this.prisma.user.update({
      where: { id },
      data: { roleId: roleRecord.id },
      include: { role: true },
    });
    return toUserRecord(updated);
  }

  async getAvatarFileId(userId: string): Promise<string | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarFileId: true },
    });
    return user?.avatarFileId ?? null;
  }

  async setAvatarFileId(userId: string, fileId: string | null): Promise<void> {
    await this.prisma.user.update({ where: { id: userId }, data: { avatarFileId: fileId } });
  }

  async anonymizeUser(
    id: string,
    replacement: { email: string; fullName: string; passwordHash: string },
  ): Promise<UserRecord | null> {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) return null;
    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        email: replacement.email,
        fullName: replacement.fullName,
        passwordHash: replacement.passwordHash,
        phone: null,
        totpSecret: null,
        totpEnabled: false,
        avatarFileId: null,
        isActive: false,
      },
      include: { role: true },
    });
    return toUserRecord(updated);
  }

  async countActiveAdmins(excludingUserId?: string): Promise<number> {
    return this.prisma.user.count({
      where: {
        role: { name: "ADMIN" },
        isActive: true,
        ...(excludingUserId ? { id: { not: excludingUserId } } : {}),
      },
    });
  }
}
