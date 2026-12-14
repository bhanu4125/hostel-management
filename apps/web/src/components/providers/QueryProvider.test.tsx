import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ApiClientError } from "@/lib/api-client";
import { createQueryClient, QueryProvider } from "./QueryProvider";

describe("createQueryClient", () => {
  it("does not retry auth/not-found API errors but retries transient ones", () => {
    const client = createQueryClient();
    const retry = client.getDefaultOptions().queries?.retry;
    if (typeof retry !== "function") {
      throw new Error("expected a retry function");
    }
    expect(retry(0, new ApiClientError(401, "UNAUTHORIZED", "x"))).toBe(false);
    expect(retry(0, new ApiClientError(403, "FORBIDDEN", "x"))).toBe(false);
    expect(retry(0, new ApiClientError(404, "NOT_FOUND", "x"))).toBe(false);
    expect(retry(0, new ApiClientError(500, "INTERNAL_ERROR", "x"))).toBe(true);
    expect(retry(2, new Error("network"))).toBe(false);
    expect(retry(0, new Error("network"))).toBe(true);
  });
});

describe("QueryProvider", () => {
  it("renders children inside the provider", () => {
    render(
      <QueryProvider>
        <p>inside provider</p>
      </QueryProvider>,
    );
    expect(screen.getByText("inside provider")).toBeTruthy();
  });
});
