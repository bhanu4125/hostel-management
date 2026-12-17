import { describe, expect, it } from "vitest";
import { hashPassword } from "../auth/auth.security.js";
import { InMemoryComplaintsRepository } from "../complaints/complaints.repository.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { formatCsvCell, toCsv } from "./csv.js";
import { ExportsService } from "./exports.service.js";

describe("toCsv", () => {
  it("escapes commas, quotes and newlines; nulls become empty", () => {
    const csv = toCsv(
      ["a", "b"],
      [
        ["x,y", 'say "hi"'],
        ["line1\nline2", null],
      ],
    );
    expect(csv).toBe('a,b\r\n"x,y","say ""hi"""\r\n"line1\nline2",');
  });

  it("guards spreadsheet formula injection in string cells", () => {
    expect(formatCsvCell("=2+5")).toBe("'=2+5");
    expect(formatCsvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(formatCsvCell("normal")).toBe("normal");
    expect(formatCsvCell(-3)).toBe("-3");
    expect(formatCsvCell(true)).toBe("true");
    expect(formatCsvCell(new Date("2026-01-01T00:00:00.000Z"))).toBe("2026-01-01T00:00:00.000Z");
  });
});

async function setup() {
  const usersRepository = new InMemoryUsersRepository();
  const complaintsRepository = new InMemoryComplaintsRepository();
  const service = new ExportsService(usersRepository, complaintsRepository);
  return { service, usersRepository, complaintsRepository };
}

describe("ExportsService", () => {
  it("exports users without ever including secret columns", async () => {
    const { service, usersRepository } = await setup();
    await usersRepository.createUser({
      fullName: "Stu Dent",
      email: "stu@example.com",
      passwordHash: hashPassword("Str0ng!Pass99"),
      phone: null,
      gender: "OTHER",
      role: "STUDENT",
    });

    const csv = await service.exportUsersCsv();
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe("id,email,fullName,phone,role,isActive,avatarFileId");
    expect(lines[1]).toContain("stu@example.com");
    expect(lines[1]).toContain("STUDENT");
    expect(csv).not.toContain("passwordHash");
    expect(csv).not.toContain("totpSecret");
    // The stored scrypt hash must not appear anywhere in the output.
    const stored = await usersRepository.findUserByEmail("stu@example.com");
    expect(csv).not.toContain(stored?.passwordHash ?? "missing");
  });

  it("drains complaints across pages honoring the filter", async () => {
    const { service, complaintsRepository } = await setup();
    const base = {
      studentId: "11111111-1111-4111-8111-111111111111",
      roomId: null,
      blockId: null,
      category: "OTHER" as const,
      description: "Something broke badly",
      priority: "LOW" as const,
    };
    await complaintsRepository.create({ ...base, title: "Open one" });
    const resolved = await complaintsRepository.create({ ...base, title: "Done, one" });
    await complaintsRepository.update(resolved.id, { status: "RESOLVED" });

    const all = await service.exportComplaintsCsv();
    expect(all.split("\r\n")).toHaveLength(3); // header + 2 rows
    expect(all).toContain('"Done, one"');

    const openOnly = await service.exportComplaintsCsv({ status: "OPEN" });
    expect(openOnly.split("\r\n")).toHaveLength(2);
    expect(openOnly).toContain("Open one");
    expect(openOnly).not.toContain("Done");
  });
});
