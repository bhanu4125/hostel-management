import type { Role } from "@hms/shared";
import type { ApiErrorBody, ApiSuccess } from "@hms/shared";
import { tokenStore, type TokenStore } from "./token-store";

/** Normalized error thrown for every non-2xx API response. */
export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: Role;
  avatarFileId?: string | null;
}

export interface MfaChallengeSession {
  user: AuthUser;
  requiresSecondFactor: true;
  mfaToken: string;
}

export type LoginResponse = AuthSession | MfaChallengeSession;

export interface AuthSession {
  user: AuthUser;
  tokens: {
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    tokenType: "Bearer";
  };
}

export interface ApiClientOptions {
  baseUrl: string;
  tokenStore?: TokenStore;
  fetchFn?: typeof fetch;
  onAuthFailure?: () => void;
}

export interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
}

type FetchFn = typeof fetch;

/**
 * Typed fetch client for the HMS envelope API.
 *
 * - Unwraps `{ success: true, data }` and normalizes `{ success: false }`
 *   into `ApiClientError` with the server's stable code/status/details.
 * - Attaches the stored Bearer token when present.
 * - On 401 (except from the refresh endpoint itself) performs exactly one
 *   deduplicated refresh — concurrent 401s share a single in-flight
 *   refresh — then retries the original request once with the new token.
 *   Refresh failure clears stored tokens and invokes `onAuthFailure`.
 */
export class ApiClient {
  private readonly baseUrl: string;
  private readonly tokens: TokenStore;
  private readonly fetchFn: FetchFn;
  private readonly onAuthFailure: (() => void) | undefined;
  private refreshPromise: Promise<boolean> | null = null;
  private csrfToken: string | null = null;

  constructor(options: ApiClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, "");
    this.tokens = options.tokenStore ?? tokenStore;
    this.fetchFn = options.fetchFn ?? ((...args) => fetch(...args));
    this.onAuthFailure = options.onAuthFailure;
  }

  get<T>(path: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, { ...options, method: "GET" });
  }

  post<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, { ...options, method: "POST", body });
  }

  patch<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, { ...options, method: "PATCH", body });
  }

  delete<T>(path: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, { ...options, method: "DELETE" });
  }

  login(email: string, password: string): Promise<LoginResponse> {
    return this.post<LoginResponse>("/auth/login", { email, password });
  }

  register(input: {
    fullName: string;
    email: string;
    password: string;
    phone?: string;
  }): Promise<AuthSession> {
    return this.post<AuthSession>("/auth/register", input);
  }

  verifyMfa(mfaToken: string, code: string): Promise<AuthSession> {
    return this.post<AuthSession>("/auth/login/mfa", { mfaToken, code });
  }

  logout(): Promise<{ loggedOut: true }> {
    // The httpOnly cookie carries the refresh token; the server clears it.
    return this.post<{ loggedOut: true }>("/auth/logout", {});
  }

  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    return this.execute<T>(path, options, false);
  }

  private async ensureCsrfToken(): Promise<void> {
    if (this.csrfToken) return;
    try {
      const response = await this.fetchFn(`${this.baseUrl}/auth/csrf`, {
        credentials: "include",
      });
      const payload: unknown = await parseJsonBody(response);
      if (isSuccessEnvelope<{ csrfToken: string }>(payload)) {
        this.csrfToken = payload.data.csrfToken;
      }
    } catch {
      // Non-browser contexts may not issue cookies; mutations proceed and
      // the server only enforces CSRF on browser-shaped requests.
    }
  }

  private async execute<T>(path: string, options: RequestOptions, isRetry: boolean): Promise<T> {
    const method = (options.method ?? "GET").toUpperCase();
    const isMutation = !["GET", "HEAD", "OPTIONS"].includes(method);
    const csrfExempt =
      path.startsWith("/auth/login") ||
      path.startsWith("/auth/register") ||
      path.startsWith("/auth/csrf") ||
      path.startsWith("/auth/refresh");
    if (isMutation && !csrfExempt) {
      await this.ensureCsrfToken();
    }
    const response = await this.fetchFn(`${this.baseUrl}${path}`, this.buildInit(options));
    const payload: unknown = await parseJsonBody(response);

    if (response.status === 401 && !isRetry && !path.startsWith("/auth/refresh")) {
      const refreshed = await this.refreshOnce();
      if (refreshed) {
        return this.execute<T>(path, options, true);
      }
    }

    if (!response.ok) {
      throw toApiClientError(response, payload);
    }
    return unwrapSuccess<T>(payload);
  }

  /** Multipart upload (files/avatars/gallery); the browser sets the boundary. */
  upload<T>(path: string, formData: FormData): Promise<T> {
    return this.request<T>(path, { method: "POST", body: formData });
  }

  private buildInit(options: RequestOptions): RequestInit {
    const { body, headers, ...rest } = options;
    const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
    const finalHeaders = new Headers(headers);
    if (body !== undefined && !isFormData && !finalHeaders.has("content-type")) {
      finalHeaders.set("content-type", "application/json");
    }
    const accessToken = this.tokens.getAccessToken();
    if (accessToken && !finalHeaders.has("authorization")) {
      finalHeaders.set("authorization", `Bearer ${accessToken}`);
    }
    if (this.csrfToken && !finalHeaders.has("x-csrf-token")) {
      finalHeaders.set("x-csrf-token", this.csrfToken);
    }
    return {
      credentials: "include",
      ...rest,
      headers: finalHeaders,
      ...(body !== undefined ? { body: isFormData ? body : JSON.stringify(body) } : {}),
    };
  }

  private refreshOnce(): Promise<boolean> {
    if (!this.refreshPromise) {
      this.refreshPromise = this.performRefresh().finally(() => {
        this.refreshPromise = null;
      });
    }
    return this.refreshPromise;
  }

  private async performRefresh(): Promise<boolean> {
    try {
      // Cookie transport: the httpOnly hms_refresh cookie rides along;
      // no refresh token is read from (or written to) client storage.
      const response = await this.fetchFn(`${this.baseUrl}/auth/refresh`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "include",
        body: JSON.stringify({}),
      });
      const payload: unknown = await parseJsonBody(response);
      if (!response.ok || !isSuccessEnvelope<AuthSession>(payload)) {
        this.tokens.clearTokens();
        this.onAuthFailure?.();
        return false;
      }
      this.tokens.setAccessToken(payload.data.tokens.accessToken);
      return true;
    } catch {
      this.tokens.clearTokens();
      this.onAuthFailure?.();
      return false;
    }
  }
}

async function parseJsonBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function isSuccessEnvelope<T>(payload: unknown): payload is ApiSuccess<T> {
  return (
    payload !== null &&
    typeof payload === "object" &&
    (payload as { success?: unknown }).success === true
  );
}

function unwrapSuccess<T>(payload: unknown): T {
  if (isSuccessEnvelope<T>(payload)) {
    return payload.data;
  }
  return payload as T;
}

function toApiClientError(response: Response, payload: unknown): ApiClientError {
  if (
    payload !== null &&
    typeof payload === "object" &&
    (payload as { success?: unknown }).success === false
  ) {
    const error = (payload as ApiErrorBody).error;
    return new ApiClientError(response.status, error.code, error.message, error.details);
  }
  return new ApiClientError(
    response.status,
    "HTTP_ERROR",
    response.statusText || `Request failed with status ${response.status}`,
  );
}

const DEFAULT_BASE_URL = process.env["NEXT_PUBLIC_API_URL"] ?? "http://localhost:4000/api/v1";

/** App-wide client singleton (browser). Tests construct their own instances. */
export const apiClient = new ApiClient({ baseUrl: DEFAULT_BASE_URL });
