import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Role } from "@hms/shared";
import type { AuthUser } from "@/lib/api-client";
import { canAccess, RoleGuard } from "./RoleGuard";

function user(role: Role): AuthUser {
  return {
    id: "u1",
    email: "u@example.com",
    fullName: "Test User",
    phone: null,
    role,
  };
}

describe("canAccess", () => {
  it("denies loading and signed-out users", () => {
    expect(canAccess(undefined)).toBe(false);
    expect(canAccess(null)).toBe(false);
  });

  it("checks roles and permissions from the shared matrix", () => {
    expect(canAccess(user("ADMIN"), { roles: ["ADMIN"] })).toBe(true);
    expect(canAccess(user("WARDEN"), { roles: ["ADMIN"] })).toBe(false);
    expect(canAccess(user("ACCOUNTANT"), { permission: "fee-invoices:record-payment" })).toBe(true);
    expect(canAccess(user("STUDENT"), { permission: "fee-invoices:record-payment" })).toBe(false);
    expect(canAccess(user("STUDENT"), {})).toBe(true);
  });
});

describe("RoleGuard", () => {
  it("shows loading, sign-in and forbidden states appropriately", () => {
    const { rerender } = render(
      <RoleGuard user={undefined}>
        <p>Secret</p>
      </RoleGuard>,
    );
    expect(screen.getByRole("status").textContent).toContain("Checking");
    expect(screen.queryByText("Secret")).toBeNull();

    rerender(
      <RoleGuard user={null}>
        <p>Secret</p>
      </RoleGuard>,
    );
    expect(screen.getByText("Sign in required")).toBeTruthy();

    rerender(
      <RoleGuard user={user("STUDENT")} permission="users:delete">
        <p>Secret</p>
      </RoleGuard>,
    );
    expect(screen.getByText("Not permitted")).toBeTruthy();
    expect(screen.getByText(/users:delete/)).toBeTruthy();
  });

  it("renders children when access is granted", () => {
    render(
      <RoleGuard user={user("WARDEN")} permission="complaints:assign">
        <p>Secret panel</p>
      </RoleGuard>,
    );
    expect(screen.getByText("Secret panel")).toBeTruthy();
  });
});
