export type AllocationStatus = "ACTIVE" | "WAITLISTED" | "ENDED" | "CANCELLED";

export interface AllocationRecord {
  id: string;
  studentId: string;
  bedId: string;
  status: AllocationStatus;
  startDate: Date;
  endDate: Date | null;
  waitlistPosition: number | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type AllocationView = AllocationRecord;

export interface AllocationListQuery {
  page: number;
  limit: number;
  studentId?: string;
  bedId?: string;
  status?: AllocationStatus;
}

export interface AllocationListResult {
  allocations: AllocationRecord[];
  total: number;
}

/** Minimal student projection the allocation service depends on. */
export interface StudentLookup {
  findUserById(id: string): Promise<{ id: string; role: string; isActive: boolean } | null>;
}

export interface AssignBedInput {
  studentId: string;
  bedId: string;
  startDate?: string | undefined;
  notes?: string | null | undefined;
}

export interface VacateBedInput {
  endDate?: string | undefined;
}

export interface TransferBedInput {
  newBedId: string;
  date?: string | undefined;
}

/** Composite inputs executed atomically by the repository adapters. */
export interface AssignAllocationInput {
  studentId: string;
  bedId: string;
  startDate: Date;
  notes: string | null;
}

/** Hook fired after a bed is freed; the waitlist engine (PR #21) plugs in here. */
export interface AllocationHooks {
  onBedVacated?: (bedId: string, actorId: string) => Promise<void>;
  /** Fired after any successful allocation mutation so caches can be dropped. */
  onAllocationsChanged?: () => Promise<void>;
}
