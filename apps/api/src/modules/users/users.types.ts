import type { Role } from "@hms/shared";
import type { UserRecord } from "../auth/auth.types.js";

export type Gender = "MALE" | "FEMALE" | "OTHER" | "PREFER_NOT_TO_SAY";

export type { UserRecord };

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
