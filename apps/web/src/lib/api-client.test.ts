import { describe, expect, it, vi } from "vitest";
import { ApiClient, ApiClientError, type AuthSession } from "./api-client";
import { MemoryTokenStore } from "./token-store";

const BASE = "http://api.test/api/v1";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function success(data: unknown) {
  return { success: true, data };
}

const SESSION: AuthSession = {
  user: {
    id: "u1",
    email: "asha@example.com",
    fullName: "Asha Rao",
    phone: null,
    role: "STUDENT",
  },
  tokens: {
    accessToken: "new-access",
    refreshToken: "new-refresh",
    expiresIn: 900,
    tokenType: "Bearer",
  },
};

function buildClient(fetchFn: typeof fetch, store = new MemoryTokenStore()) {
  return {
    client: new ApiClient({ baseUrl: BASE, fetchFn, tokenStore: store }),
    store,
  };
}

describe("ApiClient", () => {
  it("unwraps the success envelope and sends auth + JSON headers", async () => {
    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/auth/csrf")) {
        return jsonResponse(success({ csrfToken: "csrf-1" }));
      }
      return jsonResponse(success({ id: 7 }));
    });
    const { client, store } = buildClient(fetchFn as unknown as typeof fetch);
    store.setTokens({ accessToken: "tok-1", refreshToken: "ref-1" });

    const data = await client.post<{ id: number }>("/widgets", { name: "Gear" });
    expect(data).toEqual({ id: 7 });

    // First call fetches the CSRF token; the mutation itself is second.
    const [url, init] = (fetchFn.mock.calls[1] ?? []) as unknown as [string, RequestInit];
    expect(url).toBe(`${BASE}/widgets`);
    expect(init.method).toBe("POST");
    expect((init.headers as Headers).get("authorization")).toBe("Bearer tok-1");
    expect((init.headers as Headers).get("x-csrf-token")).toBe("csrf-1");
    expect(JSON.parse(String(init.body))).toEqual({ name: "Gear" });
  });

  it("normalizes error envelopes into ApiClientError with code and details", async () => {
    const fetchFn = vi.fn(async () =>
      jsonResponse(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Request validation failed",
            details: [{ path: ["email"], message: "bad" }],
          },
        },
        422,
      ),
    );
    const { client } = buildClient(fetchFn as unknown as typeof fetch);

    const error = await client.get("/widgets").catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiClientError);
    expect(error).toMatchObject({
      status: 422,
      code: "VALIDATION_ERROR",
      message: "Request validation failed",
    });
    expect((error as ApiClientError).details).toEqual([{ path: ["email"], message: "bad" }]);
  });

  it("refreshes once on 401 and retries the original request with new tokens", async () => {
    const store = new MemoryTokenStore();
    store.setTokens({ accessToken: "stale", refreshToken: "ref-old" });
    const calls: string[] = [];
    const refreshInits: RequestInit[] = [];
    const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push(url);
      if (url.endsWith("/auth/refresh")) {
        if (init) refreshInits.push(init);
        return jsonResponse(success(SESSION));
      }
      if (calls.filter((call) => call.endsWith("/me")).length === 1) {
        return jsonResponse(
          { success: false, error: { code: "UNAUTHORIZED", message: "expired" } },
          401,
        );
      }
      return jsonResponse(success({ email: "asha@example.com" }));
    });
    const { client } = buildClient(fetchFn as unknown as typeof fetch, store);

    const me = await client.get<{ email: string }>("/auth/me");
    expect(me.email).toBe("asha@example.com");
    expect(store.getAccessToken()).toBe("new-access");
    // Cookie mode: the rotated refresh token from the response is NOT persisted.
    expect(store.getRefreshToken()).toBe("ref-old");
    expect(refreshInits[0]?.credentials).toBe("include");
    expect(JSON.parse(String(refreshInits[0]?.body))).toEqual({});
    expect(calls).toEqual([`${BASE}/auth/me`, `${BASE}/auth/refresh`, `${BASE}/auth/me`]);
  });

  it("clears tokens and reports auth failure when refresh is rejected", async () => {
    const store = new MemoryTokenStore();
    store.setTokens({ accessToken: "stale", refreshToken: "ref-old" });
    const onAuthFailure = vi.fn();
    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/auth/refresh")) {
        return jsonResponse(
          { success: false, error: { code: "UNAUTHORIZED", message: "bad refresh" } },
          401,
        );
      }
      return jsonResponse(
        { success: false, error: { code: "UNAUTHORIZED", message: "expired" } },
        401,
      );
    });
    const client = new ApiClient({
      baseUrl: BASE,
      fetchFn: fetchFn as unknown as typeof fetch,
      tokenStore: store,
      onAuthFailure,
    });

    await expect(client.get("/auth/me")).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
    });
    expect(store.getAccessToken()).toBeNull();
    expect(onAuthFailure).toHaveBeenCalledOnce();
  });

  it("deduplicates concurrent refreshes into a single refresh call", async () => {
    const store = new MemoryTokenStore();
    store.setTokens({ accessToken: "stale", refreshToken: "ref-old" });
    let refreshCalls = 0;
    let meCalls = 0;
    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/auth/refresh")) {
        refreshCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 5));
        return jsonResponse(success(SESSION));
      }
      meCalls += 1;
      if (meCalls <= 2) {
        return jsonResponse(
          { success: false, error: { code: "UNAUTHORIZED", message: "expired" } },
          401,
        );
      }
      return jsonResponse(success({ ok: true }));
    });
    const { client } = buildClient(fetchFn as unknown as typeof fetch, store);

    const [a, b] = await Promise.all([client.get("/a"), client.get("/b")]);
    expect(a).toEqual({ ok: true });
    expect(b).toEqual({ ok: true });
    expect(refreshCalls).toBe(1);
  });

  it("does not attempt refresh for non-401 errors", async () => {
    const fetchFn = vi.fn(async () =>
      jsonResponse({ success: false, error: { code: "FORBIDDEN", message: "nope" } }, 403),
    );
    const { client } = buildClient(fetchFn as unknown as typeof fetch);
    await expect(client.get("/admin")).rejects.toMatchObject({ status: 403 });
    expect(fetchFn).toHaveBeenCalledOnce();
  });
});
