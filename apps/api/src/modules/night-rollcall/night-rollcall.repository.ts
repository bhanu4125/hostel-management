import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import type { AttendanceStatus, NightAttendanceRecord } from "./night-rollcall.types.js";

/** Persistence port for nightly attendance records (one per student/floor/day). */
export interface NightRollcallRepository {
  upsert(input: {
    date: Date;
    floorId: string;
    studentId: string;
    status: AttendanceStatus;
    markedById: string;
    remarks: string | null;
  }): Promise<NightAttendanceRecord>;
  listByDate(date: Date, floorId?: string): Promise<NightAttendanceRecord[]>;
}

function sameDay(a: Date, b: Date): boolean {
  return a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10);
}

function keyOf(date: Date, floorId: string, studentId: string): string {
  return `${date.toISOString().slice(0, 10)}:${floorId}:${studentId}`;
}

export class InMemoryNightRollcallRepository implements NightRollcallRepository {
  constructor(private readonly records: Map<string, NightAttendanceRecord> = new Map()) {}

  async upsert(input: {
    date: Date;
    floorId: string;
    studentId: string;
    status: AttendanceStatus;
    markedById: string;
    remarks: string | null;
  }): Promise<NightAttendanceRecord> {
    const key = keyOf(input.date, input.floorId, input.studentId);
    const existing = this.records.get(key);
    if (existing) {
      existing.status = input.status;
      existing.markedById = input.markedById;
      existing.remarks = input.remarks;
      existing.updatedAt = new Date();
      return { ...existing };
    }
    const now = new Date();
    const record: NightAttendanceRecord = {
      id: randomUUID(),
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    this.records.set(key, record);
    return { ...record };
  }

  async listByDate(date: Date, floorId?: string): Promise<NightAttendanceRecord[]> {
    return [...this.records.values()]
      .filter((r) => sameDay(r.date, date) && (floorId === undefined || r.floorId === floorId))
      .map((r) => ({ ...r }));
  }
}

export class PrismaNightRollcallRepository implements NightRollcallRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async upsert(input: {
    date: Date;
    floorId: string;
    studentId: string;
    status: AttendanceStatus;
    markedById: string;
    remarks: string | null;
  }): Promise<NightAttendanceRecord> {
    return this.prisma.nightAttendance.upsert({
      where: {
        date_floorId_studentId: {
          date: input.date,
          floorId: input.floorId,
          studentId: input.studentId,
        },
      },
      create: input,
      update: {
        status: input.status,
        markedById: input.markedById,
        remarks: input.remarks,
      },
    });
  }

  async listByDate(date: Date, floorId?: string): Promise<NightAttendanceRecord[]> {
    return this.prisma.nightAttendance.findMany({
      where: { date, ...(floorId ? { floorId } : {}) },
      orderBy: { studentId: "asc" },
    });
  }
}
