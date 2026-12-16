export interface StoredFileRecord {
  id: string;
  ownerId: string;
  filename: string;
  mimeType: string;
  size: number;
  storageKey: string;
  entityType: string | null;
  entityId: string | null;
  createdAt: Date;
}

export type FileView = StoredFileRecord;

export interface CreateFileRecordInput {
  ownerId: string;
  filename: string;
  mimeType: string;
  size: number;
  storageKey: string;
  entityType: string | null;
  entityId: string | null;
}

export interface UploadInput {
  filename: string;
  mimeType: string;
  buffer: Buffer;
  entityType?: string | null;
  entityId?: string | null;
}

export interface Actor {
  id: string;
  role: string;
}

/** Port linking a user to their avatar file (implemented by users module). */
export interface AvatarLinker {
  getAvatarFileId(userId: string): Promise<string | null>;
  setAvatarFileId(userId: string, fileId: string | null): Promise<void>;
}
