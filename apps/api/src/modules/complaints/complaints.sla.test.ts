import { describe, expect, it } from "vitest";
import { hashPassword } from "../auth/auth.security.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { InMemoryComplaintsRepository } from "./complaints.repository.js";
import {
  SLA_HOURS_BY_PRIORITY,
  computeSlaDeadline,
  evaluateSla,
  isActivelyBreached,
} from "./complaints.sla.js";
import { ComplaintsService } from "./complaints.service.js";
import type { ComplaintRecord } from "./complaints.types.js";

const PASSWORD = "Str0ng!Pass99";
const CREATED = new Date("2026-12-15T08:00:00.000Z");

function ticket(overrides: Partial<ComplaintRecord>): ComplaintRecord {
  return {
    id: "c1",
    studentId: "stu-1",
    roomId: null,
    blockId: null,
    category: "ELECTRICAL",
    title: "Fan",
    description: "Fan stopped working",
    status: "OPEN",
    priority: "URGENT",
    assignedToId: null,
    slaDueAt: null,
    resolutionNotes: null,
    resolvedAt: null,
    closedAt: null,
    deletedAt: null,
    createdAt: CREATED,
    updatedAt: CREATED,
    ...overrides,
  };
}

describe("SLA policy", () => {
  it("maps priorities to the specified windows (4h Urgent, 24h Standard, 72h Low)", () => {
    expect(SLA_HOURS_BY_PRIORITY.URGENT).toBe(4);
    expect(SLA_HOURS_BY_PRIORITY.MEDIUM).toBe(24);
    expect(SLA_HOURS_BY_PRIORITY.LOW).toBe(72);
    expect(computeSlaDeadline(CREATED, "URGENT").toISOString()).toBe("2026-12-15T12:00:00.000Z");
    expect(computeSlaDeadline(CREATED, "MEDIUM").toISOString()).toBe("2026-12-16T08:00:00.000Z");
    expect(computeSlaDeadline(CREATED, "LOW").toISOString()).toBe("2026-12-18T08:00:00.000Z");
  });

  it("escalates L1 → L2 (half window) → L3 (full window) as overdue grows", () => {
    const urgent = ticket({}); // due 12:00, window 4h
    const at = (iso: string) => new Date(iso);
    expect(evaluateSla(urgent, at("2026-12-15T11:00:00Z"))).toMatchObject({
      isBreached: false,
      escalationLevel: 0,
    });
    expect(evaluateSla(urgent, at("2026-12-15T12:30:00Z"))).toMatchObject({
      isBreached: true,
      overdueMinutes: 30,
      escalationLevel: 1,
    });
    // 2h overdue = half the 4h window passed → still L1 at exactly half, L2 beyond.
    expect(evaluateSla(urgent, at("2026-12-15T14:00:00Z")).escalationLevel).toBe(1);
    expect(evaluateSla(urgent, at("2026-12-15T14:00:01Z")).escalationLevel).toBe(2);
    // 4h overdue = full window → L3.
    expect(evaluateSla(urgent, at("2026-12-15T16:00:01Z")).escalationLevel).toBe(3);
  });

  it("prefers stored slaDueAt and evaluates terminal tickets at resolution time", () => {
    const stored = ticket({ slaDueAt: new Date("2026-12-15T10:00:00Z") });
    expect(evaluateSla(stored, new Date("2026-12-15T11:00:00Z")).slaDueAt.toISOString()).toBe(
      "2026-12-15T10:00:00.000Z",
    );
    const resolvedLate = ticket({
      status: "RESOLVED",
      resolvedAt: new Date("2026-12-15T13:00:00Z"), // due 12:00 computed
    });
    const evaluation = evaluateSla(resolvedLate, new Date("2026-12-20T00:00:00Z"));
    expect(evaluation).toMatchObject({ isBreached: true, overdueMinutes: 60 });
    expect(isActivelyBreached(resolvedLate, new Date("2026-12-20T00:00:00Z"))).toBe(false);
  });
});

async function setup(nowIso = "2026-12-15T13:00:00.000Z") {
  const usersRepository = new InMemoryUsersRepository();
  const repository = new InMemoryComplaintsRepository();
  let now = new Date(nowIso);
  const service = new ComplaintsService(
    repository,
    usersRepository,
    undefined,
    undefined,
    undefined,
    () => new Date(now.getTime()),
  );
  const student = await usersRepository.createUser({
    fullName: "Stu Dent",
    email: "stu@example.com",
    passwordHash: hashPassword(PASSWORD),
    phone: null,
    gender: "OTHER",
    role: "STUDENT",
  });
  return {
    service,
    repository,
    student,
    asActor: (user: { id: string }) => ({ id: user.id, role: "STUDENT" }),
    warden: { id: "550e8400-e29b-41d4-a716-446655440001", role: "WARDEN" },
    setNow: (d: Date) => {
      now = d;
    },
  };
}

describe("ComplaintsService SLA integration", () => {
  it("stamps slaDueAt at creation and recomputes it on priority change", async () => {
    const { service, student, asActor } = await setup();
    const created = await service.createComplaint(asActor(student), {
      studentId: student.id,
      roomId: null,
      blockId: null,
      category: "PLUMBING",
      title: "Leak",
      description: "Tap leaks all day",
      priority: "LOW",
    });
    // LOW = 72h from creation (service clock 2026-12-15T13:00Z).
    expect(created.slaDueAt?.toISOString()).toBe("2026-12-18T13:00:00.000Z");

    const urgent = await service.updateComplaint(asActor(student), created.id, {
      priority: "URGENT",
    });
    // Recomputed from createdAt (real repo time), so just assert window length.
    const windowMs = (urgent.slaDueAt?.getTime() ?? 0) - urgent.createdAt.getTime();
    expect(windowMs).toBe(4 * 3_600_000);
  });

  it("lists active breaches most-severe-first and excludes terminal tickets", async () => {
    const { service, repository, student, asActor, warden, setNow } = await setup();
    const urgent = await service.createComplaint(asActor(student), {
      studentId: student.id,
      roomId: null,
      blockId: null,
      category: "ELECTRICAL",
      title: "Sparks",
      description: "Sparking socket",
      priority: "URGENT",
    });
    const low = await service.createComplaint(asActor(student), {
      studentId: student.id,
      roomId: null,
      blockId: null,
      category: "FURNITURE",
      title: "Wobbly bed",
      description: "Bed frame wobbles",
      priority: "LOW",
    });
    // Force the LOW ticket's deadline into the past relative to the clock.
    await repository.update(low.id, { slaDueAt: new Date("2026-12-15T12:00:00.000Z") });
    // A resolved-late ticket must not appear as an active breach.
    await repository.update(urgent.id, {
      status: "RESOLVED",
      resolvedAt: new Date("2026-12-15T12:30:00Z"),
    });

    const breaches = await service.getBreaches(warden);
    expect(breaches.map((b) => b.id)).toEqual([low.id]);
    expect(breaches[0]).toMatchObject({ isBreached: true, overdueMinutes: 60 });

    // Move the clock 5h ahead: the LOW ticket (72h window, due forced to 12:00) is L3.
    setNow(new Date("2026-12-15T18:00:00.000Z"));
    const later = await service.getBreaches(warden);
    expect(later[0]?.escalationLevel).toBe(1); // 6h overdue < half of 72h window
    expect(later[0]?.overdueMinutes).toBe(360);
  });

  it("scopes breaches to the student's own tickets", async () => {
    const { service, student, asActor, setNow } = await setup();
    await service.createComplaint(asActor(student), {
      studentId: student.id,
      roomId: null,
      blockId: null,
      category: "INTERNET",
      title: "Wi-Fi down",
      description: "No connectivity since morning",
      priority: "URGENT",
    });
    // Deadline was 17:00 (13:00 + 4h); jump past it.
    setNow(new Date("2026-12-15T18:00:00.000Z"));
    const own = await service.getBreaches(asActor(student));
    expect(own).toHaveLength(1);
    const stranger = await service.getBreaches({ id: "someone-else", role: "STUDENT" });
    expect(stranger).toHaveLength(0);
  });
});
