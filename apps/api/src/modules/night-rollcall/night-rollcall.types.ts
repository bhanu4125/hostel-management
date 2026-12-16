export type AttendanceStatus = "PRESENT" | "ON_LEAVE" | "ABSENT";

export interface NightAttendanceRecord {
  id: string;
  date: Date;
  floorId: string;
  studentId: string;
  status: AttendanceStatus;
  markedById: string;
  remarks: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type NightAttendanceView = NightAttendanceRecord;

export interface RollcallEntryInput {
  studentId: string;
  status: AttendanceStatus;
  remarks?: string | null | undefined;
}

export interface FloorRollcallSummary {
  floorId: string;
  totalResidents: number;
  present: number;
  onLeave: number;
  absent: number;
  unmarked: number;
  absentStudentIds: string[];
}

export interface RollcallSummary {
  date: string;
  floors: FloorRollcallSummary[];
  totals: Omit<FloorRollcallSummary, "floorId" | "absentStudentIds">;
}

export interface Actor {
  id: string;
  role: string;
}
