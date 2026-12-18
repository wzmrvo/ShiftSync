import { parseTime, type DateStr } from '@/core/time';

import { bool, newId, nowIso, type Db } from '../types';
import type { Department } from './shifts';

export interface Station {
  id: string;
  profileId: string;
  name: string;
  department: Department;
  archived: boolean;
  createdAt: string;
}

export interface StationAssignment {
  id: string;
  profileId: string;
  shiftId: string | null;
  workDate: DateStr;
  department: Department;
  stationName: string;
  startTime: string | null;
  endTime: string | null;
  notes: string | null;
  createdAt: string;
}

export interface StationAssignmentInput {
  department: Department;
  stationName: string;
  startTime?: string | null;
  endTime?: string | null;
  notes?: string | null;
}

export interface StationUsageSummary {
  stationName: string;
  department: Department;
  count: number;
  lastWorked: DateStr;
}

const cleanOpt = (s: string | null | undefined): string | null => {
  const t = (s ?? '').trim();
  return t === '' ? null : t;
};

export function validateAssignmentInput(input: StationAssignmentInput): string | null {
  if (!input.stationName || !input.stationName.trim()) return 'Station name is required.';
  if (input.stationName.trim().length > 60) return 'Station name must be 60 characters or fewer.';
  for (const t of [input.startTime, input.endTime]) {
    if (t && t.trim()) {
      try {
        parseTime(t.trim());
      } catch {
        return `Invalid station time "${t}". Use HH:mm.`;
      }
    }
  }
  return null;
}

const ST_SELECT = `SELECT id, profile_id AS profileId, name, department, archived, created_at AS createdAt FROM stations`;
type StRow = Omit<Station, 'archived'> & { archived: number };
const mapStation = (r: StRow): Station => ({ ...r, archived: bool(r.archived) });

export async function listStations(
  db: Db,
  profileId: string,
  includeArchived = false,
): Promise<Station[]> {
  const rows = await db.all<StRow>(
    `${ST_SELECT} WHERE profile_id = ? ${includeArchived ? '' : 'AND archived = 0'} ORDER BY department, name COLLATE NOCASE`,
    [profileId],
  );
  return rows.map(mapStation);
}

export async function upsertStation(
  db: Db,
  profileId: string,
  name: string,
  department: Department,
): Promise<Station> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Station name is required.');
  const existing = await db.first<StRow>(
    `${ST_SELECT} WHERE profile_id = ? AND name = ? AND department = ?`,
    [profileId, trimmed, department],
  );
  if (existing) {
    if (existing.archived) {
      await db.run('UPDATE stations SET archived = 0 WHERE id = ?', [existing.id]);
    }
    return { ...mapStation(existing), archived: false };
  }
  const id = newId();
  const now = nowIso();
  await db.run(
    `INSERT INTO stations (id, profile_id, name, department, archived, created_at) VALUES (?, ?, ?, ?, 0, ?)`,
    [id, profileId, trimmed, department, now],
  );
  return (await db.first<StRow>(`${ST_SELECT} WHERE id = ?`, [id]).then((r) => mapStation(r!)));
}

export async function renameStation(
  db: Db,
  profileId: string,
  id: string,
  newName: string,
  newDepartment?: Department,
): Promise<void> {
  const trimmed = newName.trim();
  if (!trimmed) throw new Error('Station name is required.');
  const current = await db.first<StRow>(`${ST_SELECT} WHERE profile_id = ? AND id = ?`, [profileId, id]);
  if (!current) throw new Error('Station not found.');
  const dept = newDepartment ?? current.department;
  await db.transaction(async () => {
    await db.run('UPDATE stations SET name = ?, department = ? WHERE profile_id = ? AND id = ?', [
      trimmed,
      dept,
      profileId,
      id,
    ]);
    await db.run(
      'UPDATE station_assignments SET station_name = ?, department = ? WHERE profile_id = ? AND station_name = ? AND department = ?',
      [trimmed, dept, profileId, current.name, current.department],
    );
  });
}

export async function setStationArchived(
  db: Db,
  profileId: string,
  id: string,
  archived: boolean,
): Promise<void> {
  await db.run('UPDATE stations SET archived = ? WHERE profile_id = ? AND id = ?', [
    archived ? 1 : 0,
    profileId,
    id,
  ]);
}

export async function deleteStation(db: Db, profileId: string, id: string): Promise<void> {
  await db.run('DELETE FROM stations WHERE profile_id = ? AND id = ?', [profileId, id]);
}

const AS_SELECT = `SELECT id, profile_id AS profileId, shift_id AS shiftId,
  work_date AS workDate, department, station_name AS stationName, start_time AS startTime,
  end_time AS endTime, notes, created_at AS createdAt FROM station_assignments`;

export async function listAssignmentsForShift(
  db: Db,
  profileId: string,
  shiftId: string,
): Promise<StationAssignment[]> {
  return db.all<StationAssignment>(
    `${AS_SELECT} WHERE profile_id = ? AND shift_id = ? ORDER BY start_time, created_at`,
    [profileId, shiftId],
  );
}

export async function listAssignmentsInRange(
  db: Db,
  profileId: string,
  from: DateStr,
  to: DateStr,
): Promise<StationAssignment[]> {
  return db.all<StationAssignment>(
    `${AS_SELECT} WHERE profile_id = ? AND work_date BETWEEN ? AND ? ORDER BY work_date DESC, start_time, created_at`,
    [profileId, from, to],
  );
}

export async function listStationHistory(
  db: Db,
  profileId: string,
  department?: Department | null,
  limit = 100,
): Promise<StationAssignment[]> {
  if (department) {
    return db.all<StationAssignment>(
      `${AS_SELECT} WHERE profile_id = ? AND department = ? ORDER BY work_date DESC, created_at DESC LIMIT ?`,
      [profileId, department, limit],
    );
  }
  return db.all<StationAssignment>(
    `${AS_SELECT} WHERE profile_id = ? ORDER BY work_date DESC, created_at DESC LIMIT ?`,
    [profileId, limit],
  );
}

export async function listStationUsageStats(
  db: Db,
  profileId: string,
): Promise<StationUsageSummary[]> {
  return db.all<StationUsageSummary>(
    `SELECT station_name AS stationName, department, COUNT(*) AS count, MAX(work_date) AS lastWorked
     FROM station_assignments
     WHERE profile_id = ?
     GROUP BY station_name, department
     ORDER BY count DESC, lastWorked DESC`,
    [profileId],
  );
}

async function ensureCatalogEntries(
  db: Db,
  profileId: string,
  items: StationAssignmentInput[],
  now: string,
): Promise<void> {
  for (const item of items) {
    const err = validateAssignmentInput(item);
    if (err) throw new Error(err);
    await db.run(
      `INSERT INTO stations (id, profile_id, name, department, archived, created_at)
       VALUES (?, ?, ?, ?, 0, ?)
       ON CONFLICT(profile_id, name, department) DO UPDATE SET archived = 0`,
      [newId(), profileId, item.stationName.trim(), item.department, now],
    );
  }
}

export async function replaceShiftAssignments(
  db: Db,
  profileId: string,
  shiftId: string,
  workDate: DateStr,
  items: StationAssignmentInput[],
): Promise<void> {
  const now = nowIso();
  await db.transaction(async () => {
    await ensureCatalogEntries(db, profileId, items, now);
    await db.run('DELETE FROM station_assignments WHERE profile_id = ? AND shift_id = ?', [
      profileId,
      shiftId,
    ]);
    for (const item of items) {
      await db.run(
        `INSERT INTO station_assignments
         (id, profile_id, shift_id, attendance_id, work_date, department, station_name, start_time, end_time, notes, created_at)
         VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`,
        [
          newId(),
          profileId,
          shiftId,
          workDate,
          item.department,
          item.stationName.trim(),
          cleanOpt(item.startTime),
          cleanOpt(item.endTime),
          cleanOpt(item.notes),
          now,
        ],
      );
    }
  });
}
