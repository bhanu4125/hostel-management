import { describe, expect, it, vi } from "vitest";
import { hashPassword } from "../auth/auth.security.js";
import { InMemoryComplaintsRepository } from "../complaints/complaints.repository.js";
import { ComplaintsService } from "../complaints/complaints.service.js";
import { InMemoryUsersRepository } from "../users/users.repository.js";
import { InMemoryNotificationsRepository } from "./notifications.repository.js";
import { NotificationsService } from "./notifications.service.js";
import type { NotificationRecord } from "./notifications.types.js";

describe("NotificationsService", () => {
  it("persists, emits to the recipient's subscribers only, and tracks unread counts", async () => {
    const service = new NotificationsService(new InMemoryNotificationsRepository());
    const seen: NotificationRecord[] = [];
    const otherSeen: NotificationRecord[] = [];
    const unsubscribe = service.subscribe("user-1", (n) => seen.push(n));
    service.subscribe("user-2", (n) => otherSeen.push(n));

    const created = await service.notify({
      userId: "user-1",
      title: "Complaint resolved",
      body: "Fixed",
      entityType: "Complaint",
      entityId: "c-1",
    });
    expect(created.isRead).toBe(false);
    expect(seen).toHaveLength(1);
    expect(otherSeen).toHaveLength(0);

    unsubscribe();
    await service.notify({ userId: "user-1", title: "Second", body: "Again" });
    expect(seen).toHaveLength(1); // unsubscribed listeners stop receiving

    expect(await service.unreadCount("user-1")).toEqual({ unread: 2 });
    const page = await service.listMine("user-1", { page: 1, limit: 20 });
    expect(page.meta?.total).toBe(2);

    const read = await service.markRead("user-1", created.id);
    expect(read.isRead).toBe(true);
    expect(await service.unreadCount("user-1")).toEqual({ unread: 1 });

    const unreadOnly = await service.listMine("user-1", { page: 1, limit: 20, unreadOnly: true });
    expect(unreadOnly.meta?.total).toBe(1);

    expect(await service.markAllRead("user-1")).toEqual({ markedRead: 1 });
    expect(await service.unreadCount("user-1")).toEqual({ unread: 0 });
  });

  it("404s when marking another user's notification", async () => {
    const service = new NotificationsService(new InMemoryNotificationsRepository());
    const created = await service.notify({ userId: "user-1", title: "T", body: "B" });
    await expect(service.markRead("user-2", created.id)).rejects.toMatchObject({ statusCode: 404 });
  });

  it("receives notifications from complaint transitions", async () => {
    const usersRepository = new InMemoryUsersRepository();
    const student = await usersRepository.createUser({
      fullName: "Stu Dent",
      email: "stu@example.com",
      passwordHash: hashPassword("Str0ng!Pass99"),
      phone: null,
      gender: "OTHER",
      role: "STUDENT",
    });
    const tech = await usersRepository.createUser({
      fullName: "Tech One",
      email: "tech@example.com",
      passwordHash: hashPassword("Str0ng!Pass99"),
      phone: null,
      gender: "OTHER",
      role: "CARETAKER",
    });
    const notifications = new NotificationsService(new InMemoryNotificationsRepository());
    const notifyFn = vi.fn((input: { userId: string; title: string; body: string }) =>
      notifications.notify(input),
    );
    const complaints = new ComplaintsService(
      new InMemoryComplaintsRepository(),
      usersRepository,
      undefined,
      undefined,
      undefined,
      undefined,
      notifyFn,
    );
    const warden = { id: "550e8400-e29b-41d4-a716-446655440001", role: "WARDEN" };
    const created = await complaints.createComplaint(
      { id: student.id, role: "STUDENT" },
      {
        studentId: student.id,
        roomId: null,
        blockId: null,
        category: "ELECTRICAL",
        title: "Fan broken",
        description: "Fan stopped working",
        priority: "HIGH",
      },
    );
    await complaints.assignComplaint(warden, created.id, tech.id);
    expect(notifyFn).toHaveBeenCalledWith(
      expect.objectContaining({ userId: student.id, entityId: created.id }),
    );
    const inbox = await notifications.listMine(student.id, { page: 1, limit: 20 });
    expect(inbox.meta?.total).toBe(1);
    expect(inbox.data[0]?.title).toBe("Complaint assigned");
  });
});
