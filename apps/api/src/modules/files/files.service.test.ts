import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { InMemoryFilesRepository } from "./files.repository.js";
import { FilesService, sanitizeFilename } from "./files.service.js";
import { InMemoryFileStorage, LocalDiskFileStorage } from "./files.storage.js";

const student = { id: "11111111-1111-4111-8111-111111111111", role: "STUDENT" };
const otherStudent = { id: "22222222-2222-4222-8222-222222222222", role: "STUDENT" };
const warden = { id: "33333333-3333-4333-8333-333333333333", role: "WARDEN" };

function setup(maxSizeBytes?: number) {
  const storage = new InMemoryFileStorage();
  const service = new FilesService(
    new InMemoryFilesRepository(),
    storage,
    maxSizeBytes === undefined ? {} : { maxSizeBytes },
  );
  return { service, storage };
}

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);

describe("FilesService.upload", () => {
  it("stores a valid image and serves its bytes back to the owner", async () => {
    const { service } = setup();
    const stored = await service.upload(student, {
      filename: "avatar.png",
      mimeType: "image/png",
      buffer: PNG,
    });
    expect(stored.size).toBe(PNG.length);
    expect(stored.storageKey).toMatch(new RegExp(`^${student.id}/[0-9a-f-]+\\.png$`));

    const downloaded = await service.download(student, stored.id);
    expect(downloaded.buffer.equals(PNG)).toBe(true);
    expect(downloaded.file.mimeType).toBe("image/png");
  });

  it("rejects unsupported types, empty files and oversized uploads", async () => {
    const { service } = setup(8);
    await expect(
      service.upload(student, {
        filename: "notes.exe",
        mimeType: "application/x-msdownload",
        buffer: PNG,
      }),
    ).rejects.toMatchObject({ statusCode: 415 });
    await expect(
      service.upload(student, {
        filename: "empty.png",
        mimeType: "image/png",
        buffer: Buffer.alloc(0),
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
    await expect(
      service.upload(student, {
        filename: "big.png",
        mimeType: "image/png",
        buffer: Buffer.alloc(9),
      }),
    ).rejects.toMatchObject({ statusCode: 413 });
  });

  it("sanitizes client-supplied filenames", () => {
    expect(sanitizeFilename("../../etc/passwd")).toBe("passwd");
    expect(sanitizeFilename("C:\\Users\\x\\photo.jpg")).toBe("photo.jpg");
    expect(sanitizeFilename("")).toBe("upload");
  });
});

describe("FilesService visibility", () => {
  it("hides files from other students (404) but lets staff read them", async () => {
    const { service } = setup();
    const stored = await service.upload(student, {
      filename: "complaint.jpg",
      mimeType: "image/jpeg",
      buffer: PNG,
      entityType: "Complaint",
      entityId: "c-1",
    });

    await expect(service.getForActor(otherStudent, stored.id)).rejects.toMatchObject({
      statusCode: 404,
    });
    expect((await service.getForActor(warden, stored.id)).id).toBe(stored.id);
    await expect(service.getForActor(student, "missing")).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it("filters entity listings to the owner's files for students", async () => {
    const { service } = setup();
    await service.upload(student, {
      filename: "mine.jpg",
      mimeType: "image/jpeg",
      buffer: PNG,
      entityType: "Complaint",
      entityId: "c-1",
    });
    await service.upload(otherStudent, {
      filename: "theirs.jpg",
      mimeType: "image/jpeg",
      buffer: PNG,
      entityType: "Complaint",
      entityId: "c-1",
    });

    expect(await service.listByEntity(student, "Complaint", "c-1")).toHaveLength(1);
    expect(await service.listByEntity(warden, "Complaint", "c-1")).toHaveLength(2);
  });

  it("only the owner can delete, and deletion removes the bytes", async () => {
    const { service, storage } = setup();
    const stored = await service.upload(student, {
      filename: "temp.png",
      mimeType: "image/png",
      buffer: PNG,
    });

    await expect(service.delete(warden, stored.id)).rejects.toMatchObject({ statusCode: 404 });

    await service.delete(student, stored.id);
    expect(await storage.get(stored.storageKey)).toBeNull();
    await expect(service.getForActor(student, stored.id)).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});

describe("LocalDiskFileStorage", () => {
  const dirs: string[] = [];
  afterAll(async () => {
    await Promise.all(dirs.map((d) => rm(d, { recursive: true, force: true })));
  });

  it("round-trips bytes on disk and rejects keys escaping the root", async () => {
    const root = await mkdtemp(join(tmpdir(), "hms-files-"));
    dirs.push(root);
    const storage = new LocalDiskFileStorage(root);

    await storage.put("owner-1/pic.png", PNG, "image/png");
    expect((await storage.get("owner-1/pic.png"))?.equals(PNG)).toBe(true);
    expect(await storage.get("missing.png")).toBeNull();

    await storage.delete("owner-1/pic.png");
    expect(await storage.get("owner-1/pic.png")).toBeNull();

    await expect(storage.put("../escape.png", PNG, "image/png")).rejects.toThrow(/escapes/);
  });
});
