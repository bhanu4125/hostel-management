import type {
  ComplaintListQuery,
  ComplaintListResult,
  ComplaintRecord,
} from "../complaints/complaints.types.js";
import type { UserListQuery, UserListResult, UserRecord } from "../users/users.types.js";

export type { ComplaintRecord, UserRecord };

/** Narrow read ports — exports never bypass repository pagination rules. */
export interface UsersExportSource {
  listUsers(query: UserListQuery): Promise<UserListResult>;
}

export interface ComplaintsExportSource {
  list(query: ComplaintListQuery): Promise<ComplaintListResult>;
}

export interface ComplaintsExportFilter {
  status?: ComplaintListQuery["status"];
  category?: ComplaintListQuery["category"];
  priority?: ComplaintListQuery["priority"];
}
