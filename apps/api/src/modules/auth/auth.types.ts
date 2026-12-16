import type { Role } from "@hms/shared";

/** Shape attached to `req.user` by the authenticate middleware. */
export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
}

/** Internal user record as persisted by the repository. */
export interface UserRecord {
  id: string;
  email: string;
  fullName: string;
  passwordHash: string;
  phone: string | null;
  role: Role;
  roleId: string;
  isActive: boolean;
  totpSecret: string | null;
  totpEnabled: boolean;
  avatarFileId: string | null;
}

/** Public projection returned to clients — never includes the password hash. */
export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: Role;
  avatarFileId: string | null;
}

export interface RefreshTokenRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedById: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: Date;
}

export interface SessionView {
  id: string;
  createdAt: Date;
  expiresAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
  isCurrent: boolean;
}

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  /** Access-token lifetime in seconds, for clients to schedule refreshes. */
  expiresIn: number;
  tokenType: "Bearer";
}

export interface SessionContext {
  ipAddress?: string;
  userAgent?: string;
}

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: Role;
  iat: number;
  exp: number;
}

export interface AuthServiceConfig {
  jwtSecret: string;
  accessExpiresIn: string;
  refreshExpiresInDays: number;
}

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    role: user.role,
    avatarFileId: user.avatarFileId,
  };
}
