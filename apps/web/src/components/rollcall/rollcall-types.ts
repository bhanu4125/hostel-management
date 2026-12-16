export type AttendanceStatus = "PRESENT" | "ON_LEAVE" | "ABSENT";

export interface ResidentRow {
  studentId: string;
  label: string;
  roomLabel: string;
}

export interface AttendanceRecordView {
  id: string;
  date: string;
  floorId: string;
  studentId: string;
  status: AttendanceStatus;
  remarks: string | null;
}

export interface FloorSummaryView {
  floorId: string;
  totalResidents: number;
  present: number;
  onLeave: number;
  absent: number;
  unmarked: number;
  absentStudentIds: string[];
}

export interface RollcallSummaryView {
  date: string;
  floors: FloorSummaryView[];
  totals: Omit<FloorSummaryView, "floorId" | "absentStudentIds">;
}

export const STATUS_LABELS: Record<AttendanceStatus, string> = {
  PRESENT: "Present",
  ON_LEAVE: "On leave",
  ABSENT: "Absent",
};
