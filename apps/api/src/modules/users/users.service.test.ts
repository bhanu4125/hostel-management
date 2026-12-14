import { describe, expect, it } from "vitest";
import { hashPassword } from "../auth/auth.security.js";
import { InMemoryUsersRepository } from "./users.repository.js";
import { UsersService } from "./users.service.js";

const PASSWORD = "Str0ng!Pass99";

async function buildSeededService() {
  const repository = new InMemoryUsersRepository();
  const service = new UsersService(repository);
  const admin = await repository.createUser({
    fullName: "Root Admin",
    email: "admin@example.com",
    passwordHash: hashPassword(PASSWORD),
    phone: null,
    gender: "OTHER",
    role: "ADMIN",
  });
  return { repository, service, admin };
}

describe("UsersService.createUser", () => {
  it("provisions staff of any role with a hashed password", async () => {
    const { service, repository } = await buildSeededService();
    const warden = await service.createUser({
      fullName: "Wanda Warden",
      email: "warden@example.com",
      password: PASSWORD,
      gender: "FEMALE",
      role: "WARDEN",
    });
    expect(warden.role).toBe("WARDEN");
    const stored = await repository.findUserByEmail("warden@example.com");
    expect(stored?.passwordHash.startsWith("scrypt$")).toBe(true);
  });

  it("rejects duplicate emails with 409", async () => {
    const { service } = await buildSeededService();
    await expect(
      service.createUser({
        fullName: "Copy Cat",
        email: "admin@example.com",
        password: PASSWORD,
        gender: "OTHER",
        role: "STUDENT",
      }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });
});

describe("UsersService.listUsers", () => {
  it("paginates and filters by search, role and status", async () => {
    const { service } = await buildSeededService();
    for (let i = 1; i <= 3; i += 1) {
      await service.createUser({
        fullName: `Student ${i}`,
        email: `student${i}@example.com`,
        password: PASSWORD,
        gender: "OTHER",
        role: "STUDENT",
      });
    }
    await service.createUser({
      fullName: "Manny Mess",
      email: "mess@example.com",
      password: PASSWORD,
      gender: "MALE",
      role: "MESS_MANAGER",
    });

    const page = await service.listUsers({
      page: 1,
      limit: 2,
      sortOrder: "asc",
    });
    expect(page.data).toHaveLength(2);
    expect(page.meta?.total).toBe(5);
    expect(page.meta?.hasNextPage).toBe(true);

    const students = await service.listUsers({
      page: 1,
      limit: 20,
      role: "STUDENT",
      sortOrder: "asc",
    });
    expect(students.meta?.total).toBe(3);

    const searched = await service.listUsers({
      page: 1,
      limit: 20,
      search: "mess@example",
      sortOrder: "asc",
    });
    expect(searched.data.map((user) => user.email)).toEqual(["mess@example.com"]);
  });
});

describe("UsersService role assignment and status", () => {
  it("assigns roles but refuses self-service role changes", async () => {
    const { service, admin } = await buildSeededService();
    const student = await service.createUser({
      fullName: "Stu Dent",
      email: "stu@example.com",
      password: PASSWORD,
      gender: "OTHER",
      role: "STUDENT",
    });
    const promoted = await service.assignRole(admin.id, student.id, "CARETAKER");
    expect(promoted.role).toBe("CARETAKER");

    await expect(service.assignRole(admin.id, admin.id, "STUDENT")).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  it("protects the last active administrator from demotion and deactivation", async () => {
    const { service, admin } = await buildSeededService();
    const secondAdmin = await service.createUser({
      fullName: "Second Admin",
      email: "admin2@example.com",
      password: PASSWORD,
      gender: "OTHER",
      role: "ADMIN",
    });

    // With two admins, demoting/deactivating the other is fine.
    const demoted = await service.assignRole(admin.id, secondAdmin.id, "WARDEN");
    expect(demoted.role).toBe("WARDEN");

    // Now the seeded admin is the last one standing.
    await expect(service.assignRole(secondAdmin.id, admin.id, "STUDENT")).rejects.toMatchObject({
      statusCode: 403,
    });
    await expect(service.setActive(secondAdmin.id, admin.id, false)).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  it("refuses self-deactivation and toggles other accounts", async () => {
    const { service, admin } = await buildSeededService();
    const student = await service.createUser({
      fullName: "Stu Dent",
      email: "stu@example.com",
      password: PASSWORD,
      gender: "OTHER",
      role: "STUDENT",
    });
    await expect(service.setActive(admin.id, admin.id, false)).rejects.toMatchObject({
      statusCode: 403,
    });
    const deactivated = await service.setActive(admin.id, student.id, false);
    const reactivated = await service.setActive(admin.id, student.id, true);
    // PublicUser does not expose isActive; verify via the listing filter.
    expect(deactivated.id).toBe(student.id);
    expect(reactivated.id).toBe(student.id);
    const activeOnly = await service.listUsers({
      page: 1,
      limit: 20,
      isActive: true,
      sortOrder: "asc",
    });
    expect(activeOnly.data.some((user) => user.id === student.id)).toBe(true);
  });

  it("updates own profile fields and 404s unknown users", async () => {
    const { service, admin } = await buildSeededService();
    const updated = await service.updateProfile(admin.id, {
      fullName: "Renamed Admin",
      phone: "+91 90000-00000",
    });
    expect(updated.fullName).toBe("Renamed Admin");
    await expect(service.getUser("missing-id")).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});
