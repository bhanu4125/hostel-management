import { randomUUID } from "node:crypto";
import { paginate } from "@hms/shared";
import { AppError, badRequest, forbidden, notFound } from "../../common/errors.js";
import type { FileStorage } from "./files.storage.js";
import type { FilesRepository } from "./files.repository.js";
import type {
  Actor,
  AvatarLinker,
  FileView,
  StoredFileRecord,
  UploadInput,
} from "./files.types.js";

/** Avatars must be raster profile images — no PDFs, no animated GIF surprises. */
export const AVATAR_MIME_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

/** Content types accepted for avatars, complaint attachments and gallery photos. */
export const ALLOWED_MIME_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "application/pdf": ".pdf",
};

export const DEFAULT_MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MiB

const STAFF_ROLES = new Set(["ADMIN", "WARDEN", "CARETAKER", "MESS_MANAGER", "ACCOUNTANT"]);

export interface FilesServiceOptions {
  maxSizeBytes?: number;
}

/**
 * File storage core: validated uploads into a storage adapter with metadata
 * in the repository. Reading is owner-or-staff; other students get a 404 so
 * file existence is never enumerable across accounts.
 */
export class FilesService {
  private readonly maxSizeBytes: number;

  constructor(
    private readonly repository: FilesRepository,
    private readonly storage: FileStorage,
    options: FilesServiceOptions = {},
    private readonly avatarLinker?: AvatarLinker,
  ) {
    this.maxSizeBytes = options.maxSizeBytes ?? DEFAULT_MAX_FILE_SIZE_BYTES;
  }

  /**
   * Set the caller's own avatar: validates a raster image, links it to the
   * user, and removes the previous avatar file so storage does not leak.
   */
  async setAvatar(actor: Actor, input: UploadInput): Promise<FileView> {
    if (!AVATAR_MIME_TYPES[input.mimeType]) {
      throw new AppError(
        415,
        "UNSUPPORTED_MEDIA_TYPE",
        `Avatar must be a JPEG, PNG or WebP image, got "${input.mimeType}"`,
      );
    }
    const stored = await this.upload(actor, {
      ...input,
      entityType: "UserAvatar",
      entityId: actor.id,
    });
    if (this.avatarLinker) {
      const previousId = await this.avatarLinker.getAvatarFileId(actor.id);
      await this.avatarLinker.setAvatarFileId(actor.id, stored.id);
      if (previousId && previousId !== stored.id) {
        await this.delete(actor, previousId).catch(() => undefined);
      }
    }
    return stored;
  }

  /** Any authenticated user may view another user's avatar (directory photos). */
  async downloadAvatar(userId: string): Promise<{ file: StoredFileRecord; buffer: Buffer }> {
    const fileId = this.avatarLinker ? await this.avatarLinker.getAvatarFileId(userId) : null;
    if (!fileId) throw notFound("Avatar");
    const file = await this.repository.findById(fileId);
    if (!file) throw notFound("Avatar");
    const buffer = await this.storage.get(file.storageKey);
    if (!buffer) throw notFound("Avatar");
    return { file, buffer };
  }

  async removeAvatar(actor: Actor): Promise<void> {
    if (!this.avatarLinker) return;
    const fileId = await this.avatarLinker.getAvatarFileId(actor.id);
    await this.avatarLinker.setAvatarFileId(actor.id, null);
    if (fileId) await this.delete(actor, fileId).catch(() => undefined);
  }

  /** The hostel photo wall is curated: only wardens/admins add gallery photos. */
  async upload(actor: Actor, input: UploadInput): Promise<FileView> {
    if (input.entityType === "Gallery" && actor.role !== "WARDEN" && actor.role !== "ADMIN") {
      throw forbidden("Only wardens and admins can add photos to the hostel gallery");
    }
    const extension = ALLOWED_MIME_TYPES[input.mimeType];
    if (!extension) {
      throw new AppError(
        415,
        "UNSUPPORTED_MEDIA_TYPE",
        `Unsupported file type "${input.mimeType}". Allowed: ${Object.keys(ALLOWED_MIME_TYPES).join(", ")}`,
      );
    }
    if (input.buffer.length === 0) {
      throw badRequest("File is empty");
    }
    if (input.buffer.length > this.maxSizeBytes) {
      throw new AppError(
        413,
        "PAYLOAD_TOO_LARGE",
        `File exceeds the maximum size of ${this.maxSizeBytes} bytes`,
      );
    }

    const filename = sanitizeFilename(input.filename);
    const storageKey = `${actor.id}/${randomUUID()}${extension}`;
    await this.storage.put(storageKey, input.buffer, input.mimeType);
    try {
      return await this.repository.create({
        ownerId: actor.id,
        filename,
        mimeType: input.mimeType,
        size: input.buffer.length,
        storageKey,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
      });
    } catch (error) {
      // Do not orphan the binary when the metadata write fails.
      await this.storage.delete(storageKey).catch(() => undefined);
      throw error;
    }
  }

  async getForActor(actor: Actor, id: string): Promise<FileView> {
    return this.requireVisible(actor, id);
  }

  async download(actor: Actor, id: string): Promise<{ file: StoredFileRecord; buffer: Buffer }> {
    const file = await this.requireVisible(actor, id);
    const buffer = await this.storage.get(file.storageKey);
    if (!buffer) throw notFound("File content");
    return { file, buffer };
  }

  async listMine(actor: Actor, page: number, limit: number) {
    const { files, total } = await this.repository.listByOwner(actor.id, page, limit);
    return paginate(files, { page, limit, total });
  }

  /**
   * Gallery photos (entityType "Gallery"), newest first, images only.
   * Visible to every authenticated user; uploads are curator-restricted.
   */
  async listGallery(_actor: Actor, page: number, limit: number) {
    const files = (await this.repository.listByEntityType("Gallery")).filter((f) =>
      f.mimeType.startsWith("image/"),
    );
    const start = (page - 1) * limit;
    return paginate(files.slice(start, start + limit), { page, limit, total: files.length });
  }

  async listByEntity(actor: Actor, entityType: string, entityId: string): Promise<FileView[]> {
    const files = await this.repository.listByEntity(entityType, entityId);
    if (STAFF_ROLES.has(actor.role)) return files;
    return files.filter((f) => f.ownerId === actor.id);
  }

  /** Warden/admin moderation delete (e.g. removing a complaint attachment). */
  async forceDelete(actor: Actor, id: string): Promise<void> {
    if (actor.role !== "WARDEN" && actor.role !== "ADMIN") {
      throw forbidden("Only a warden or admin can delete another user's file");
    }
    const file = await this.repository.findById(id);
    if (!file) throw notFound("File");
    await this.repository.delete(id);
    await this.storage.delete(file.storageKey).catch(() => undefined);
  }

  async delete(actor: Actor, id: string): Promise<void> {
    const file = await this.repository.findById(id);
    if (!file || file.ownerId !== actor.id) throw notFound("File");
    await this.repository.delete(id);
    await this.storage.delete(file.storageKey).catch(() => undefined);
  }

  private async requireVisible(actor: Actor, id: string): Promise<StoredFileRecord> {
    const file = await this.repository.findById(id);
    if (!file) throw notFound("File");
    if (
      file.ownerId !== actor.id &&
      !STAFF_ROLES.has(actor.role) &&
      file.entityType !== "Gallery"
    ) {
      throw notFound("File");
    }
    return file;
  }
}

/** Strip any client-supplied path so display names can never traverse. */
export function sanitizeFilename(filename: string): string {
  const base = filename.split(/[\\/]/).pop()?.trim() ?? "";
  const cleaned = base.replace(/[^\w.\- ]+/g, "_").slice(0, 160);
  return cleaned.length > 0 ? cleaned : "upload";
}
