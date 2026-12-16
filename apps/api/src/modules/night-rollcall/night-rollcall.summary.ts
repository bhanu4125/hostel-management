import type {
  FloorRollcallSummary,
  NightAttendanceRecord,
  RollcallSummary,
} from "./night-rollcall.types.js";

/**
 * Pure roll-call summarization: residents per floor (from ACTIVE
 * allocations resolved to floors) joined with the day's records.
 * Students with no record count as unmarked — never silently present.
 */
export function summarizeRollcall(
  date: string,
  residentsByFloor: ReadonlyMap<string, readonly string[]>,
  records: readonly NightAttendanceRecord[],
  floorIds?: readonly string[],
): RollcallSummary {
  const recordByStudent = new Map(records.map((r) => [r.studentId, r]));
  const floors: FloorRollcallSummary[] = [];
  const considered = floorIds ?? [...residentsByFloor.keys()];

  for (const floorId of considered) {
    const residents = residentsByFloor.get(floorId) ?? [];
    let present = 0;
    let onLeave = 0;
    let absent = 0;
    const absentStudentIds: string[] = [];
    for (const studentId of residents) {
      const record = recordByStudent.get(studentId);
      if (!record) continue;
      if (record.status === "PRESENT") present += 1;
      else if (record.status === "ON_LEAVE") onLeave += 1;
      else {
        absent += 1;
        absentStudentIds.push(studentId);
      }
    }
    floors.push({
      floorId,
      totalResidents: residents.length,
      present,
      onLeave,
      absent,
      unmarked: Math.max(residents.length - present - onLeave - absent, 0),
      absentStudentIds,
    });
  }

  const totals = floors.reduce(
    (acc, f) => ({
      totalResidents: acc.totalResidents + f.totalResidents,
      present: acc.present + f.present,
      onLeave: acc.onLeave + f.onLeave,
      absent: acc.absent + f.absent,
      unmarked: acc.unmarked + f.unmarked,
    }),
    { totalResidents: 0, present: 0, onLeave: 0, absent: 0, unmarked: 0 },
  );

  return { date, floors, totals };
}
