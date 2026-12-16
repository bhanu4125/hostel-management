import type { Role } from "@hms/shared";
import type { UserRecord } from "../auth/auth.types.js";

export type Gender = "MALE" | "FEMALE" | "OTHER" | "PREFER_NOT_TO_SAY";

import type { PublicUser } from "../auth/auth.types.js";

export type { UserRecord };

/** Public user plus activation flag, for admin listing/management views. */
export interface AdminUserView extends PublicUser {
  isActive: boolean;
}

export function toAdminUserView(user: UserRecord): AdminUserView {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    role: user.role,
    avatarFileId: user.avatarFileId,
    isActive: user.isActive,
  };
}

export interface UserListQuery {
  page: number;
  limit: number;
  search?: string;
  role?: Role;
  isActive?: boolean;
}

export interface UserListResult {
  users: UserRecord[];
  total: number;
}

export interface CreateUserInput {
  fullName: string;
  email: string;
  passwordHash: string;
  phone: string | null;
  gender: Gender;
  role: Role;
}

export interface UpdateUserInput {
  fullName?: string;
  phone?: string | null;
  gender?: Gender;
  isActive?: boolean;
}
