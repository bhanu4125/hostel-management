import { describe, expect, it } from "vitest";
import { InMemoryFilesRepository } from "./files.repository.js";
import { FilesService } from "./files.service.js";
import { InMemoryFileStorage } from "./files.storage.js";

const warden = { id: "33333333-3333-4333-8333-333333333333", role: "WARDEN" };
const student = { id: "11111111-1111-4111-8111-111111111111", role: "STUDENT" };
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

function setup() {
  return new FilesService(new InMemoryFilesRepository(), new InMemoryFileStorage());
}

describe("hostel gallery", () => {
  it("lets curators add photos everyone can list and download", async () => {
    const service = setup();
    const photo = await service.upload(warden, {
      filename: "fest.jpg",
      mimeType: "image/jpeg",
      buffer: PNG,
      entityType: "Gallery",
    });

    const page = await service.listGallery(student, 1, 20);
    expect(page.meta?.total).toBe(1);
    expect(page.data[0]?.id).toBe(photo.id);

    // A student who does not own the photo can still view it (photo wall).
    const downloaded = await service.download(student, photo.id);
    expect(downloaded.buffer.equals(PNG)).toBe(true);
  });

  it("forbids students from curating the wall", async () => {
    const service = setup();
    await expect(
      service.upload(student, {
        filename: "selfie.png",
        mimeType: "image/png",
        buffer: PNG,
        entityType: "Gallery",
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("excludes non-image gallery files from the wall", async () => {
    const service = setup();
    await service.upload(warden, {
      filename: "rules.pdf",
      mimeType: "application/pdf",
      buffer: PNG,
      entityType: "Gallery",
    });
    await service.upload(warden, {
      filename: "sports.png",
      mimeType: "image/png",
      buffer: PNG,
      entityType: "Gallery",
    });

    const page = await service.listGallery(student, 1, 20);
    expect(page.meta?.total).toBe(1);
    expect(page.data[0]?.filename).toBe("sports.png");
  });
});
