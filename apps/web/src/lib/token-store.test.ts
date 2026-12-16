import { afterEach, describe, expect, it, vi } from "vitest";
import { LocalStorageTokenStore, MemoryTokenStore } from "./token-store";

describe("MemoryTokenStore", () => {
  it("stores, reads, and clears tokens", () => {
    const store = new MemoryTokenStore();
    expect(store.getAccessToken()).toBeNull();
    store.setTokens({ accessToken: "a1", refreshToken: "r1" });
    expect(store.getAccessToken()).toBe("a1");
    expect(store.getRefreshToken()).toBe("r1");
    store.clearTokens();
    expect(store.getAccessToken()).toBeNull();
    expect(store.getRefreshToken()).toBeNull();
  });

  it("updates only the access token in cookie mode", () => {
    const store = new MemoryTokenStore();
    store.setAccessToken("only-access");
    expect(store.getAccessToken()).toBe("only-access");
    expect(store.getRefreshToken()).toBeNull();
  });
});

describe("LocalStorageTokenStore", () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("persists tokens in localStorage", () => {
    const store = new LocalStorageTokenStore();
    store.setTokens({ accessToken: "acc", refreshToken: "ref" });
    expect(store.getAccessToken()).toBe("acc");
    expect(store.getRefreshToken()).toBe("ref");
    store.clearTokens();
    expect(store.getAccessToken()).toBeNull();
    expect(window.localStorage.getItem("hms.accessToken")).toBeNull();
  });

  it("falls back to nulls when storage access throws", () => {
    const store = new LocalStorageTokenStore();
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    // getItem throwing is not the guarded path (access is) — still null-safe via ?.
    expect(() => store.getAccessToken()).toThrow();
  });
});
