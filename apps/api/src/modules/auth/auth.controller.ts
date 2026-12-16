import type { Request, Response } from "express";
import { success } from "@hms/shared";
import { unauthorized } from "../../common/errors.js";
import { CSRF_COOKIE, generateCsrfToken } from "../../middleware/csrf.js";
import {
  REFRESH_COOKIE,
  REFRESH_COOKIE_PATH,
  buildRefreshCookieAttributes,
  refreshTokenFromRequest,
  type RefreshCookieOptions,
} from "./auth.cookies.js";
import { hashRefreshToken } from "./auth.security.js";
import type { AuthService } from "./auth.service.js";
import type { SessionContext } from "./auth.types.js";
import type { LoginInput, LogoutInput, RefreshInput, RegisterInput } from "./auth.validator.js";

function sessionContext(req: Request): SessionContext {
  const context: SessionContext = {};
  if (req.ip) {
    context.ipAddress = req.ip;
  }
  const userAgent = req.header("user-agent");
  if (userAgent) {
    context.userAgent = userAgent;
  }
  return context;
}

export class AuthController {
  constructor(
    private readonly service: AuthService,
    private readonly cookieOptions: RefreshCookieOptions = {},
  ) {}

  private setRefreshCookie(res: Response, refreshToken: string): void {
    res.appendHeader(
      "set-cookie",
      `${REFRESH_COOKIE}=${encodeURIComponent(refreshToken)}; ${buildRefreshCookieAttributes(this.cookieOptions)}`,
    );
  }

  register = async (req: Request, res: Response): Promise<void> => {
    const result = await this.service.register(req.body as RegisterInput, sessionContext(req));
    this.setRefreshCookie(res, result.tokens.refreshToken);
    res.status(201).json(success(result));
  };

  login = async (req: Request, res: Response): Promise<void> => {
    const result = await this.service.login(req.body as LoginInput, sessionContext(req));
    this.setRefreshCookie(res, result.tokens.refreshToken);
    res.status(200).json(success(result));
  };

  refresh = async (req: Request, res: Response): Promise<void> => {
    const { refreshToken: bodyToken } = (req.body ?? {}) as RefreshInput;
    const refreshToken = refreshTokenFromRequest(req) ?? bodyToken;
    if (!refreshToken) {
      throw unauthorized("Refresh token is required");
    }
    const result = await this.service.refresh(refreshToken, sessionContext(req));
    this.setRefreshCookie(res, result.tokens.refreshToken);
    res.status(200).json(success(result));
  };

  logout = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw unauthorized();
    }
    const { refreshToken: bodyToken } = (req.body ?? {}) as LogoutInput;
    const refreshToken = bodyToken ?? refreshTokenFromRequest(req) ?? undefined;
    await this.service.logout(req.user.id, refreshToken);
    res.appendHeader(
      "set-cookie",
      `${REFRESH_COOKIE}=; Path=${REFRESH_COOKIE_PATH}; HttpOnly; SameSite=Lax; Max-Age=0`,
    );
    res.status(200).json(success({ loggedOut: true }));
  };

  getCsrfToken = async (_req: Request, res: Response): Promise<void> => {
    const token = generateCsrfToken();
    res.appendHeader(
      "set-cookie",
      `${CSRF_COOKIE}=${token}; Path=/; SameSite=Lax${process.env["NODE_ENV"] === "production" ? "; Secure" : ""}`,
    );
    res.status(200).json(success({ csrfToken: token }));
  };

  private currentTokenHash(req: Request): string | undefined {
    const token =
      refreshTokenFromRequest(req) ??
      (req.body as { refreshToken?: string } | undefined)?.refreshToken;
    return token ? hashRefreshToken(token) : undefined;
  }

  listSessions = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw unauthorized();
    }
    res
      .status(200)
      .json(success(await this.service.listSessions(req.user.id, this.currentTokenHash(req))));
  };

  revokeSession = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw unauthorized();
    }
    const result = await this.service.revokeSession(
      req.user.id,
      req.params["id"] ?? "",
      this.currentTokenHash(req),
    );
    if (result.wasCurrent) {
      res.appendHeader(
        "set-cookie",
        `${REFRESH_COOKIE}=; Path=${REFRESH_COOKIE_PATH}; HttpOnly; SameSite=Lax; Max-Age=0`,
      );
    }
    res.status(200).json(success({ revoked: result.revoked }));
  };

  me = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw unauthorized();
    }
    const user = await this.service.getCurrentUser(req.user.id);
    res.status(200).json(success(user));
  };
}
