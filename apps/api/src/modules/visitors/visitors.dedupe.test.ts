import { describe, expect, it } from "vitest";
import { hashPassword } from "../auth/auth.security.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { InMemoryVisitorsRepository } from "./visitors.repository.js";
import { VisitorsService, type VisitorUserLookup } from "./visitors.service.js";

const PASSWORD = "Str0ng!Pass99";

describe("VisitorsService.listVisitors host lookup dedupe", () => {
  it("looks up each distinct host once per page instead of once per visitor", async () => {
    const usersRepository = new InMemoryUsersRepository();
    const host = await usersRepository.createUser({
      fullName: "Stu Dent",
      email: "stu@example.com",
      passwordHash: hashPassword(PASSWORD),
      phone: null,
      gender: "OTHER",
      role: "STUDENT",
    });
    const otherHost = await usersRepository.createUser({
      fullName: "Ola Host",
      email: "ola@example.com",
      passwordHash: hashPassword(PASSWORD),
      phone: null,
      gender: "OTHER",
      role: "STUDENT",
    });

    let lookups = 0;
    const countingLookup: VisitorUserLookup = {
      findUserById: async (id) => {
        lookups += 1;
        const user = await usersRepository.findUserById(id);
        return user
          ? {
              id: user.id,
              fullName: user.fullName,
              email: user.email,
              role: user.role,
              isActive: user.isActive,
            }
          : null;
      },
    };

    const repository = new InMemoryVisitorsRepository();
    const service = new VisitorsService(repository, countingLookup, usersRepository, {});
    const asStudent = { id: host.id, role: "STUDENT" };
    for (const name of ["Dad", "Mom", "Brother"]) {
      await service.createVisitor(asStudent, {
        hostId: host.id,
        visitorName: name,
        phone: "+91 90000-00000",
        purpose: "Family visit",
        expectedAt: null,
        idProofType: null,
        idProofNumber: null,
      });
    }
    await service.createVisitor(
      { id: otherHost.id, role: "STUDENT" },
      {
        hostId: otherHost.id,
        visitorName: "Friend",
        phone: "+91 90000-00000",
        purpose: "Visit",
        expectedAt: null,
        idProofType: null,
        idProofNumber: null,
      },
    );

    lookups = 0;
    const page = await service.listVisitors(
      { id: "security-1", role: "CARETAKER" },
      { page: 1, limit: 20, sortOrder: "asc" },
    );
    expect(page.meta?.total).toBe(4);
    // 4 visitors, 2 distinct hosts → 2 lookups (was 4).
    expect(lookups).toBe(2);
    expect(page.data.every((v) => v.hostLabel !== null)).toBe(true);
    expect(page.data.filter((v) => v.hostLabel?.includes("Stu Dent"))).toHaveLength(3);
  });
});
