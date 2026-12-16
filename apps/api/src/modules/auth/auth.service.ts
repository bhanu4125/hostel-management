import { conflict, forbidden, notFound, unauthorized } from "../../common/errors.js";
import type { AuthRepository } from "./auth.repository.js";
import {
  buildOtpAuthUrl,
  generateRefreshToken,
  generateTotpSecret,
  hashPassword,
  hashRefreshToken,
  parseDurationToSeconds,
  signAccessToken,
  signMfaChallenge,
  totpCode,
  verifyMfaChallenge,
  verifyPassword,
  verifyTotp,
} from "./auth.security.js";
import {
  toPublicUser,
  type AuthServiceConfig,
  type IssuedTokens,
  type PublicUser,
  type SessionContext,
  type SessionView,
  type UserRecord,
} from "./auth.types.js";
import type { LoginInput, RegisterInput } from "./auth.validator.js";

export interface AuthResult {
  user: PublicUser;
  tokens: IssuedTokens;
}

export type LoginResult =
  AuthResult | { user: PublicUser; requiresSecondFactor: true; mfaToken: string };

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Registration, credential login, refresh-token rotation and logout.
 *
 * Refresh tokens are opaque, single-use and rotated on every use: the
 * presented token is revoked and linked to its replacement. Presenting an
 * already-rotated token is treated as token theft — every session for the
 * user is revoked before the request is rejected.
 */
export class AuthService {
  private readonly accessExpiresInSeconds: number;

  constructor(
    private readonly repository: AuthRepository,
    private readonly config: AuthServiceConfig,
  ) {
    this.accessExpiresInSeconds = parseDurationToSeconds(config.accessExpiresIn);
  }

  async register(input: RegisterInput, context: SessionContext = {}): Promise<AuthResult> {
    if (input.role && input.role !== "STUDENT") {
      throw forbidden(
        "Public registration cannot create privileged accounts; an administrator must provision staff users",
      );
    }
    const existing = await this.repository.findUserByEmail(input.email);
    if (existing) {
      throw conflict("An account with this email already exists");
    }
    const user = await this.repository.createUser({
      email: input.email,
      fullName: input.fullName,
      passwordHash: hashPassword(input.password),
      phone: input.phone ?? null,
      role: "STUDENT",
    });
    const tokens = await this.issueSession(user, context);
    return { user: toPublicUser(user), tokens };
  }

  async login(input: LoginInput, context: SessionContext = {}): Promise<LoginResult> {
    const user = await this.repository.findUserByEmail(input.email);
    // Generic failure for unknown email or wrong password: no enumeration.
    if (!user || !verifyPassword(input.password, user.passwordHash)) {
      throw unauthorized("Invalid email or password");
    }
    if (!user.isActive) {
      throw forbidden("This account has been deactivated");
    }
    if (user.totpEnabled && user.totpSecret) {
      return {
        user: toPublicUser(user),
        requiresSecondFactor: true,
        mfaToken: signMfaChallenge(user.id, this.config.jwtSecret),
      };
    }
    await this.repository.touchLastLogin(user.id);
    const tokens = await this.issueSession(user, context);
    return { user: toPublicUser(user), tokens };
  }

  async loginWithMfa(
    mfaToken: string,
    code: string,
    context: SessionContext = {},
  ): Promise<AuthResult> {
    let payload;
    try {
      payload = verifyMfaChallenge(mfaToken, this.config.jwtSecret);
    } catch {
      throw unauthorized("Invalid or expired MFA challenge");
    }
    const user = await this.repository.findUserById(payload.sub);
    if (!user || !user.isActive || !user.totpEnabled || !user.totpSecret) {
      throw unauthorized("Invalid or expired MFA challenge");
    }
    if (!verifyTotp(user.totpSecret, code)) {
      throw unauthorized("Invalid MFA code");
    }
    await this.repository.touchLastLogin(user.id);
    const tokens = await this.issueSession(user, context);
    return { user: toPublicUser(user), tokens };
  }

  async changePassword(
    userId: string,
    input: { currentPassword: string; newPassword: string },
  ): Promise<void> {
    const user = await this.repository.findUserById(userId);
    if (!user || !verifyPassword(input.currentPassword, user.passwordHash)) {
      throw unauthorized("Current password is incorrect");
    }
    await this.repository.updatePasswordHash(userId, hashPassword(input.newPassword));
    await this.repository.revokeAllRefreshTokens(userId);
  }

  async setupMfa(userId: string): Promise<{ secret: string; otpauthUrl: string }> {
    const user = await this.repository.findUserById(userId);
    if (!user) throw unauthorized("Authenticated user no longer exists");
    if (user.totpEnabled) throw conflict("MFA is already enabled for this account");
    const secret = generateTotpSecret();
    await this.repository.setTotpSecret(userId, secret, false);
    return { secret, otpauthUrl: buildOtpAuthUrl(user.email, secret) };
  }

  async enableMfa(userId: string, code: string): Promise<void> {
    const user = await this.repository.findUserById(userId);
    if (!user?.totpSecret) throw conflict("Start MFA setup before enabling it");
    if (!verifyTotp(user.totpSecret, code)) {
      throw unauthorized("Invalid MFA code");
    }
    await this.repository.setTotpSecret(userId, user.totpSecret, true);
  }

  async disableMfa(
    userId: string,
    input: { password: string; code?: string | undefined },
  ): Promise<void> {
    const user = await this.repository.findUserById(userId);
    if (!user || !verifyPassword(input.password, user.passwordHash)) {
      throw unauthorized("Current password is incorrect");
    }
    if (!user.totpEnabled) return;
    if (!input.code || !user.totpSecret || !verifyTotp(user.totpSecret, input.code)) {
      throw unauthorized("Invalid MFA code");
    }
    await this.repository.setTotpSecret(userId, null, false);
  }

  /** Current TOTP code for a stored secret (used by tests/diagnostics). */
  currentTotpCode(secret: string): string {
    return totpCode(secret);
  }

  async refresh(refreshToken: string, context: SessionContext = {}): Promise<AuthResult> {
    const record = await this.repository.findRefreshTokenByHash(hashRefreshToken(refreshToken));
    if (!record) {
      throw unauthorized("Invalid refresh token");
    }
    if (record.revokedAt !== null) {
      if (record.replacedById !== null) {
        // Reuse of a *rotated* token means the old token leaked: revoke all.
        // A merely logged-out token (no replacement) is simply invalid and
        // must not disturb the user's other sessions.
        await this.repository.revokeAllRefreshTokens(record.userId);
        throw unauthorized("Refresh token reuse detected; all sessions revoked");
      }
      throw unauthorized("Invalid refresh token");
    }
    if (record.expiresAt <= new Date()) {
      throw unauthorized("Refresh token expired; please sign in again");
    }
    const user = await this.repository.findUserById(record.userId);
    if (!user || !user.isActive) {
      throw unauthorized("Invalid refresh token");
    }
    const tokens = await this.issueSession(user, context, record.id);
    return { user: toPublicUser(user), tokens };
  }

  async logout(userId: string, refreshToken?: string): Promise<void> {
    if (refreshToken) {
      const record = await this.repository.findRefreshTokenByHash(hashRefreshToken(refreshToken));
      if (record && record.userId === userId) {
        await this.repository.revokeRefreshToken(record.id);
        return;
      }
      // Unknown or foreign token: fall through and revoke nothing silently.
      return;
    }
    await this.repository.revokeAllRefreshTokens(userId);
  }

  async listSessions(userId: string, currentTokenHash?: string): Promise<SessionView[]> {
    const records = await this.repository.listActiveRefreshTokens(userId);
    return records.map((record) => ({
      id: record.id,
      createdAt: record.createdAt,
      expiresAt: record.expiresAt,
      ipAddress: record.ipAddress,
      userAgent: record.userAgent,
      isCurrent: currentTokenHash !== undefined && record.tokenHash === currentTokenHash,
    }));
  }

  async revokeSession(
    userId: string,
    sessionId: string,
    currentTokenHash?: string,
  ): Promise<{ revoked: boolean; wasCurrent: boolean }> {
    const records = await this.repository.listActiveRefreshTokens(userId);
    const target = records.find((r) => r.id === sessionId);
    if (!target) throw notFound("Session");
    const revoked = await this.repository.revokeRefreshTokenForUser(sessionId, userId);
    return {
      revoked,
      wasCurrent: currentTokenHash !== undefined && target.tokenHash === currentTokenHash,
    };
  }

  async getCurrentUser(userId: string): Promise<PublicUser> {
    const user = await this.repository.findUserById(userId);
    if (!user) {
      throw unauthorized("Authenticated user no longer exists");
    }
    return toPublicUser(user);
  }

  private async issueSession(
    user: UserRecord,
    context: SessionContext,
    replacingTokenId?: string,
  ): Promise<IssuedTokens> {
    const accessToken = signAccessToken(
      { userId: user.id, email: user.email, role: user.role },
      this.config.jwtSecret,
      this.accessExpiresInSeconds,
    );
    const refreshToken = generateRefreshToken();
    const record = await this.repository.createRefreshToken({
      userId: user.id,
      tokenHash: hashRefreshToken(refreshToken),
      expiresAt: new Date(Date.now() + this.config.refreshExpiresInDays * DAY_MS),
      ...(context.ipAddress ? { ipAddress: context.ipAddress } : {}),
      ...(context.userAgent ? { userAgent: context.userAgent } : {}),
    });
    if (replacingTokenId) {
      await this.repository.revokeRefreshToken(replacingTokenId, record.id);
    }
    return {
      accessToken,
      refreshToken,
      expiresIn: this.accessExpiresInSeconds,
      tokenType: "Bearer",
    };
  }
}
