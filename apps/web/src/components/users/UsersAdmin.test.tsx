import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UsersAdmin, type AdminUser } from "./UsersAdmin";

const ADMIN: AdminUser = {
  id: "admin-1",
  email: "admin@example.com",
  fullName: "Root Admin",
  phone: null,
  role: "ADMIN",
  isActive: true,
};
const STUDENT: AdminUser = {
  id: "student-1",
  email: "stu@example.com",
  fullName: "Stu Dent",
  phone: null,
  role: "STUDENT",
  isActive: true,
};
const INACTIVE: AdminUser = {
  id: "warden-1",
  email: "warden@example.com",
  fullName: "Wanda Warden",
  phone: null,
  role: "WARDEN",
  isActive: false,
};

function renderAdmin(overrides: Partial<Parameters<typeof UsersAdmin>[0]> = {}) {
  const props = {
    users: [ADMIN, STUDENT, INACTIVE],
    currentUserId: ADMIN.id,
    search: "",
    onSearchChange: vi.fn(),
    onAssignRole: vi.fn(),
    onToggleStatus: vi.fn(),
    ...overrides,
  };
  render(<UsersAdmin {...props} />);
  return props;
}

describe("UsersAdmin", () => {
  it("renders names, emails, role badges and status badges", () => {
    renderAdmin();
    expect(screen.getByText("Stu Dent")).toBeTruthy();
    expect(screen.getByText("stu@example.com")).toBeTruthy();
    expect(screen.getAllByText("Student").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Active").length).toBeGreaterThan(0);
    expect(screen.getByText("Inactive")).toBeTruthy();
  });

  it("disables role/status actions on the signed-in user's own row", () => {
    renderAdmin();
    const ownAssign = screen.getAllByRole("button", { name: "Assign role" })[0];
    const ownToggle = screen.getAllByRole("button", { name: "Deactivate" })[0];
    expect((ownAssign as HTMLButtonElement).disabled).toBe(true);
    expect((ownToggle as HTMLButtonElement).disabled).toBe(true);
  });

  it("forwards search keystrokes to the container", () => {
    const props = renderAdmin();
    fireEvent.change(screen.getByLabelText("Search users"), {
      target: { value: "stu" },
    });
    expect(props.onSearchChange).toHaveBeenCalledWith("stu");
  });

  it("toggles status for other users with the right verb", () => {
    const props = renderAdmin();
    // Deactivate the (active) student; activate the inactive warden.
    fireEvent.click(screen.getAllByRole("button", { name: "Deactivate" })[1] as HTMLElement);
    expect(props.onToggleStatus).toHaveBeenCalledWith(STUDENT);
    fireEvent.click(screen.getByRole("button", { name: "Activate" }));
    expect(props.onToggleStatus).toHaveBeenCalledWith(INACTIVE);
  });

  it("assigns a new role through the modal", async () => {
    const props = renderAdmin();
    fireEvent.click(screen.getAllByRole("button", { name: "Assign role" })[1] as HTMLElement);

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Stu Dent/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText("New role"), {
      target: { value: "CARETAKER" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Assign role" }));

    await waitFor(() => {
      expect(props.onAssignRole).toHaveBeenCalledWith(STUDENT, "CARETAKER");
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows the empty state when nobody matches", () => {
    renderAdmin({ users: [] });
    expect(screen.getByText("No users match your search.")).toBeTruthy();
  });

  it("shows a loading status while fetching", () => {
    renderAdmin({ isLoading: true, users: [] });
    expect(screen.getByRole("status").textContent).toContain("Loading users");
  });
});
