export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface TokenStore {
  getAccessToken(): string | null;
  getRefreshToken(): string | null;
  setTokens(tokens: TokenPair): void;
  /** Cookie-mode sessions keep only the access token client-side. */
  setAccessToken(accessToken: string): void;
  clearTokens(): void;
}

export class MemoryTokenStore implements TokenStore {
  private tokens: { accessToken: string; refreshToken: string | null } | null = null;

  getAccessToken(): string | null {
    return this.tokens?.accessToken ?? null;
  }

  getRefreshToken(): string | null {
    return this.tokens?.refreshToken ?? null;
  }

  setTokens(tokens: TokenPair): void {
    this.tokens = tokens;
  }

  setAccessToken(accessToken: string): void {
    this.tokens = { accessToken, refreshToken: this.tokens?.refreshToken ?? null };
  }

  clearTokens(): void {
    this.tokens = null;
  }
}

const ACCESS_KEY = "hms.accessToken";
const REFRESH_KEY = "hms.refreshToken";

/** Browser persistence; SSR-safe (falls back to memory without `window`). */
export class LocalStorageTokenStore implements TokenStore {
  getAccessToken(): string | null {
    return this.storage()?.getItem(ACCESS_KEY) ?? null;
  }

  getRefreshToken(): string | null {
    return this.storage()?.getItem(REFRESH_KEY) ?? null;
  }

  setTokens(tokens: TokenPair): void {
    const storage = this.storage();
    storage?.setItem(ACCESS_KEY, tokens.accessToken);
    storage?.setItem(REFRESH_KEY, tokens.refreshToken);
  }

  setAccessToken(accessToken: string): void {
    this.storage()?.setItem(ACCESS_KEY, accessToken);
  }

  clearTokens(): void {
    const storage = this.storage();
    storage?.removeItem(ACCESS_KEY);
    storage?.removeItem(REFRESH_KEY);
  }

  private storage(): Storage | null {
    try {
      return typeof window === "undefined" ? null : window.localStorage;
    } catch {
      return null;
    }
  }
}

const fallbackStore = new MemoryTokenStore();

/** Shared store: localStorage in the browser, memory during SSR/tests. */
export const tokenStore: TokenStore =
  typeof window === "undefined" ? fallbackStore : new LocalStorageTokenStore();
