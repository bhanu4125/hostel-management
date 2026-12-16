import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import type { Role } from "@hms/shared";
import { ROLES } from "@hms/shared";
import type { RefreshTokenRecord, UserRecord } from "./auth.types.js";

/**
 * Persistence port for auth. The service depends on this interface, so the
 * unit tests run against the in-memory adapter below while production uses
 * Prisma (PostgreSQL). Neither adapter leaks storage details upward.
 */
export interface AuthRepository {
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  createUser(input: {
    email: string;
    fullName: string;
    passwordHash: string;
    phone: string | null;
    role: Role;
  }): Promise<UserRecord>;
  createRefreshToken(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<RefreshTokenRecord>;
  findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
  revokeRefreshToken(id: string, replacedById?: string): Promise<void>;
  revokeAllRefreshTokens(userId: string): Promise<void>;
  listActiveRefreshTokens(userId: string): Promise<RefreshTokenRecord[]>;
  revokeRefreshTokenForUser(id: string, userId: string): Promise<boolean>;
  updatePasswordHash(userId: string, passwordHash: string): Promise<void>;
  setTotpSecret(userId: string, secret: string | null, enabled: boolean): Promise<void>;
  touchLastLogin(userId: string): Promise<void>;
}

/** Role ids for the in-memory adapter; stable strings, seeded for all roles. */
const IN_MEMORY_ROLE_IDS: Record<Role, string> = Object.fromEntries(
  ROLES.map((role) => [role, `in-memory-role-${role.toLowerCase()}`]),
) as Record<Role, string>;

export class InMemoryAuthRepository implements AuthRepository {
  /**
   * The store is injectable so integration tests can share one map with
   * InMemoryUsersRepository — mirroring production, where both Prisma
   * adapters read the same `users` table.
   */
  constructor(private readonly users: Map<string, UserRecord> = new Map()) {}
  private readonly refreshTokens = new Map<string, RefreshTokenRecord>();

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    for (const user of this.users.values()) {
      if (user.email === email) return { ...user };
    }
    return null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const user = this.users.get(id);
    return user ? { ...user } : null;
  }

  async createUser(input: {
    email: string;
    fullName: string;
    passwordHash: string;
    phone: string | null;
    role: Role;
  }): Promise<UserRecord> {
    const user: UserRecord = {
      id: randomUUID(),
      email: input.email,
      fullName: input.fullName,
      passwordHash: input.passwordHash,
      phone: input.phone,
      role: input.role,
      roleId: IN_MEMORY_ROLE_IDS[input.role],
      isActive: true,
      totpSecret: null,
      totpEnabled: false,
      avatarFileId: null,
    };
    this.users.set(user.id, user);
    return { ...user };
  }

  async createRefreshToken(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<RefreshTokenRecord> {
    const record: RefreshTokenRecord = {
      id: randomUUID(),
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      revokedAt: null,
      replacedById: null,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
      createdAt: new Date(),
    };
    this.refreshTokens.set(record.id, record);
    return { ...record };
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    for (const record of this.refreshTokens.values()) {
      if (record.tokenHash === tokenHash) return { ...record };
    }
    return null;
  }

  async revokeRefreshToken(id: string, replacedById?: string): Promise<void> {
    const record = this.refreshTokens.get(id);
    if (!record) return;
    record.revokedAt = new Date();
    record.replacedById = replacedById ?? null;
  }

  async revokeAllRefreshTokens(userId: string): Promise<void> {
    for (const record of this.refreshTokens.values()) {
      if (record.userId === userId && record.revokedAt === null) {
        record.revokedAt = new Date();
      }
    }
  }

  async listActiveRefreshTokens(userId: string): Promise<RefreshTokenRecord[]> {
    const now = new Date();
    return [...this.refreshTokens.values()]
      .filter(
        (r) => r.userId === userId && r.revokedAt === null && r.expiresAt.getTime() > now.getTime(),
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((r) => ({ ...r }));
  }

  async revokeRefreshTokenForUser(id: string, userId: string): Promise<boolean> {
    const record = this.refreshTokens.get(id);
    if (!record || record.userId !== userId || record.revokedAt !== null) return false;
    record.revokedAt = new Date();
    return true;
  }

  async updatePasswordHash(userId: string, passwordHash: string): Promise<void> {
    const user = this.users.get(userId);
    if (user) user.passwordHash = passwordHash;
  }

  async setTotpSecret(userId: string, secret: string | null, enabled: boolean): Promise<void> {
    const user = this.users.get(userId);
    if (user) {
      user.totpSecret = secret;
      user.totpEnabled = enabled;
    }
  }

  async touchLastLogin(_userId: string): Promise<void> {
    // The in-memory adapter does not model lastLoginAt; the field is
    // maintained by the Prisma adapter.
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

/** Prisma-backed adapter used in production (see src/index.ts wiring). */
export class PrismaAuthRepository implements AuthRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { role: true },
    });
    return user ? toUserRecord(user) : null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { role: true },
    });
    return user ? toUserRecord(user) : null;
  }

  async createUser(input: {
    email: string;
    fullName: string;
    passwordHash: string;
    phone: string | null;
    role: Role;
  }): Promise<UserRecord> {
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
        roleId: role.id,
      },
      include: { role: true },
    });
    return toUserRecord(user);
  }

  async createRefreshToken(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<RefreshTokenRecord> {
    const record = await this.prisma.refreshToken.create({
      data: {
        userId: input.userId,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
      },
    });
    return { ...record };
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    const record = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
    });
    return record ? { ...record } : null;
  }

  async revokeRefreshToken(id: string, replacedById?: string): Promise<void> {
    await this.prisma.refreshToken.update({
      where: { id },
      data: { revokedAt: new Date(), replacedById: replacedById ?? null },
    });
  }

  async revokeAllRefreshTokens(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async listActiveRefreshTokens(userId: string): Promise<RefreshTokenRecord[]> {
    return this.prisma.refreshToken.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    });
  }

  async revokeRefreshTokenForUser(id: string, userId: string): Promise<boolean> {
    const result = await this.prisma.refreshToken.updateMany({
      where: { id, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return result.count > 0;
  }

  async updatePasswordHash(userId: string, passwordHash: string): Promise<void> {
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash } });
  }

  async setTotpSecret(userId: string, secret: string | null, enabled: boolean): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { totpSecret: secret, totpEnabled: enabled },
    });
  }

  async touchLastLogin(userId: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { lastLoginAt: new Date() },
    });
  }
}
