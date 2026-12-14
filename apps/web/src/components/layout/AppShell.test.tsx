import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Role } from "@hms/shared";
import type { AuthUser } from "@/lib/api-client";
import { NAV_ITEMS, visibleNavItems } from "@/lib/nav";
import { AppShell } from "./AppShell";

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    onClick,
    ...rest
  }: {
    children: React.ReactNode;
    href: string;
    onClick?: () => void;
  }) => (
    <a href={href} onClick={onClick} {...rest}>
      {children}
    </a>
  ),
}));

function userFor(role: Role): AuthUser {
  return {
    id: `id-${role}`,
    email: `${role.toLowerCase()}@example.com`,
    fullName: `${role} User`,
    phone: null,
    role,
  };
}

describe("visibleNavItems", () => {
  it("shows every destination to ADMIN", () => {
    expect(visibleNavItems("ADMIN")).toHaveLength(NAV_ITEMS.length);
  });

  it("restricts destinations per role from the shared matrix", () => {
    const labels = (role: Role) => visibleNavItems(role).map((item) => item.label);
    expect(labels("STUDENT")).toContain("Gate Passes");
    expect(labels("STUDENT")).not.toContain("Users");
    expect(labels("STUDENT")).not.toContain("Audit Logs");
    expect(labels("MESS_MANAGER")).toContain("Mess");
    expect(labels("MESS_MANAGER")).not.toContain("Fees");
    expect(labels("ACCOUNTANT")).toContain("Fees");
    expect(labels("ACCOUNTANT")).not.toContain("Mess");
    expect(labels("CARETAKER")).toContain("Visitors");
    expect(labels("CARETAKER")).not.toContain("Audit Logs");
    expect(labels("WARDEN")).toContain("Audit Logs");
  });
});

describe("AppShell", () => {
  it("renders only role-visible nav, role badge and sign-out for a student", () => {
    const onSignOut = vi.fn();
    render(
      <AppShell user={userFor("STUDENT")} onSignOut={onSignOut}>
        <p>Dashboard body</p>
      </AppShell>,
    );
    expect(screen.getByText("Dashboard body")).toBeTruthy();
    expect(screen.getAllByText("Student").length).toBeGreaterThan(0);
    // Sidebar (desktop) links:
    const sidebar = screen.getByLabelText("Primary");
    expect(within(sidebar).getByRole("link", { name: "Gate Passes" })).toBeTruthy();
    expect(within(sidebar).queryByRole("link", { name: "Users" })).toBeNull();
    expect(within(sidebar).queryByRole("link", { name: "Audit Logs" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(onSignOut).toHaveBeenCalledOnce();
  });

  it("marks the current route as the active page", () => {
    render(
      <AppShell user={userFor("ADMIN")} onSignOut={() => {}}>
        <p>Body</p>
      </AppShell>,
    );
    const sidebar = screen.getByLabelText("Primary");
    const active = within(sidebar).getByRole("link", { name: "Dashboard" });
    expect(active.getAttribute("aria-current")).toBe("page");
    expect(within(sidebar).getAllByRole("link")).toHaveLength(NAV_ITEMS.length);
  });

  it("opens and closes the mobile drawer from topbar controls", () => {
    render(
      <AppShell user={userFor("WARDEN")} onSignOut={() => {}}>
        <p>Body</p>
      </AppShell>,
    );
    expect(screen.queryByLabelText("Mobile navigation")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Open navigation" }));
    const drawer = screen.getByLabelText("Mobile navigation");
    expect(within(drawer).getByRole("link", { name: "Audit Logs" })).toBeTruthy();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByLabelText("Mobile navigation")).toBeNull();
  });
});
