import type { HolidayPayType } from '@/core/duty';
import { shiftDurationMinutes, type DateStr } from '@/core/time';

import { bool, newId, nowIso, type Db } from '../types';

export type Department = 'SERVICE' | 'PRODUCTION';
export const DEPARTMENTS: Department[] = ['SERVICE', 'PRODUCTION'];
export const departmentLabel = (d: Department | null | undefined) =>
  d === 'SERVICE' ? 'Service' : d === 'PRODUCTION' ? 'Production' : '—';

export interface ShiftTemplate {
  id: string;
  profileId: string;
  name: string;
  startMin: number;
  endMin: number;
  color: string;
  description: string | null;
  department: Department | null;
  sortOrder: number;
  archived: boolean;
}

export interface TemplateInput {
  name: string;
  startMin: number;
  endMin: number;
  color: string;
  description?: string | null;
  department?: Department | null;
}

export interface Shift {
  id: string;
  profileId: string;
  workDate: DateStr;
  templateId: string | null;
  name: string;
  startMin: number;
  endMin: number;
  otMinutes: number;
  holidayPay: HolidayPayType;
  color: string;
  department: Department | null;
  notes: string | null;
}

export interface ShiftInput {
  workDate: DateStr;
  templateId?: string | null;
  name: string;
  startMin: number;
  endMin: number;
  otMinutes?: number;
  holidayPay?: HolidayPayType;
  color: string;
  department?: Department | null;
  notes?: string | null;
}

function validateTimes(startMin: number, endMin: number): string | null {
  for (const v of [startMin, endMin]) {
    if (!Number.isInteger(v) || v < 0 || v > 1439) return 'Times must be between 00:00 and 23:59.';
  }
  if (startMin === endMin) return 'Start and end time cannot be the same.';
  return null;
}

export function validateTemplate(t: TemplateInput): string | null {
  if (!t.name.trim()) return 'Preset name is required.';
  return validateTimes(t.startMin, t.endMin);
}

export function validateShift(s: ShiftInput): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.workDate)) return 'Invalid date.';
  if (!s.name.trim()) return 'Shift name is required.';
  const ot = s.otMinutes ?? 0;
  if (!Number.isFinite(ot) || ot < 0 || ot > 720) {
    return 'Overtime must be between 0 and 12 hours.';
  }
  return validateTimes(s.startMin, s.endMin);
}

const T_SELECT = `SELECT id, profile_id AS profileId, name, start_min AS startMin, end_min AS endMin, color,
  description, department, sort_order AS sortOrder, archived FROM shift_templates`;

type TRow = Omit<ShiftTemplate, 'archived'> & { archived: number };
const mapT = (r: TRow): ShiftTemplate => ({ ...r, archived: bool(r.archived) });

export async function listTemplates(
  db: Db,
  profileId: string,
  includeArchived = false,
): Promise<ShiftTemplate[]> {
  const rows = await db.all<TRow>(
    `${T_SELECT} WHERE profile_id = ? ${includeArchived ? '' : 'AND archived = 0'} ORDER BY sort_order, name`,
    [profileId],
  );
  return rows.map(mapT);
}

export async function getTemplate(
  db: Db,
  profileId: string,
  id: string,
): Promise<ShiftTemplate | null> {
  const r = await db.first<TRow>(`${T_SELECT} WHERE profile_id = ? AND id = ?`, [profileId, id]);
  return r ? mapT(r) : null;
}

export async function createTemplate(
  db: Db,
  profileId: string,
  t: TemplateInput,
): Promise<string> {
  const err = validateTemplate(t);
  if (err) throw new Error(err);
  const id = newId();
  const now = nowIso();
  const max = await db.first<{ m: number | null }>(
    'SELECT MAX(sort_order) AS m FROM shift_templates WHERE profile_id = ?',
    [profileId],
  );
  await db.run(
    `INSERT INTO shift_templates (id, profile_id, name, start_min, end_min, color, description, department, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      profileId,
      t.name.trim(),
      t.startMin,
      t.endMin,
      t.color,
      t.description ?? null,
      t.department ?? null,
      (max?.m ?? -1) + 1,
      now,
      now,
    ],
  );
  return id;
}

/** Updates a reusable preset. Existing calendar duty days keep their own copied times. */
export async function updateTemplate(
  db: Db,
  profileId: string,
  id: string,
  t: TemplateInput,
): Promise<void> {
  const err = validateTemplate(t);
  if (err) throw new Error(err);
  await db.run(
    `UPDATE shift_templates SET name = ?, start_min = ?, end_min = ?, color = ?, description = ?, department = ?, updated_at = ?
     WHERE profile_id = ? AND id = ?`,
    [
      t.name.trim(),
      t.startMin,
      t.endMin,
      t.color,
      t.description ?? null,
      t.department ?? null,
      nowIso(),
      profileId,
      id,
    ],
  );
}

export async function setTemplateArchived(
  db: Db,
  profileId: string,
  id: string,
  archived: boolean,
) {
  await db.run('UPDATE shift_templates SET archived = ?, updated_at = ? WHERE profile_id = ? AND id = ?', [
    archived ? 1 : 0,
    nowIso(),
    profileId,
    id,
  ]);
}

export async function deleteTemplate(db: Db, profileId: string, id: string) {
  await db.run('DELETE FROM shift_templates WHERE profile_id = ? AND id = ?', [profileId, id]);
}

const S_SELECT = `SELECT id, profile_id AS profileId, work_date AS workDate, template_id AS templateId, name,
  start_min AS startMin, end_min AS endMin, ot_minutes AS otMinutes, holiday_pay AS holidayPay,
  color, department, notes FROM shifts`;

export async function listShifts(
  db: Db,
  profileId: string,
  from: DateStr,
  to: DateStr,
): Promise<Shift[]> {
  return db.all<Shift>(
    `${S_SELECT} WHERE profile_id = ? AND work_date BETWEEN ? AND ? ORDER BY work_date, start_min`,
    [profileId, from, to],
  );
}

export async function getShift(db: Db, profileId: string, id: string): Promise<Shift | null> {
  return db.first<Shift>(`${S_SELECT} WHERE profile_id = ? AND id = ?`, [profileId, id]);
}

export async function createShift(db: Db, profileId: string, s: ShiftInput): Promise<string> {
  const err = validateShift(s);
  if (err) throw new Error(err);
  const id = newId();
  const now = nowIso();
  const otMinutes = Math.round(s.otMinutes ?? 0);
  const holidayPay: HolidayPayType = s.holidayPay ?? 'NONE';
  await db.run(
    `INSERT INTO shifts (id, profile_id, work_date, template_id, name, start_min, end_min, ot_minutes, holiday_pay, color, department, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      profileId,
      s.workDate,
      s.templateId ?? null,
      s.name.trim(),
      s.startMin,
      s.endMin,
      otMinutes,
      holidayPay,
      s.color,
      s.department ?? null,
      s.notes ?? null,
      now,
      now,
    ],
  );
  return id;
}

/** Creates a calendar duty day by copying a preset's values. */
export async function createShiftFromTemplate(
  db: Db,
  profileId: string,
  templateId: string,
  workDate: DateStr,
  holidayPay: HolidayPayType = 'NONE',
) {
  const t = await getTemplate(db, profileId, templateId);
  if (!t) throw new Error('Preset not found.');
  return createShift(db, profileId, {
    workDate,
    templateId: t.id,
    name: t.name,
    startMin: t.startMin,
    endMin: t.endMin,
    otMinutes: 0,
    holidayPay,
    color: t.color,
    department: t.department,
  });
}

/** Updates a calendar duty day without touching its reusable preset. */
export async function updateShift(
  db: Db,
  profileId: string,
  id: string,
  s: ShiftInput,
): Promise<void> {
  const err = validateShift(s);
  if (err) throw new Error(err);
  const now = nowIso();
  const otMinutes = Math.round(s.otMinutes ?? 0);
  const holidayPay: HolidayPayType = s.holidayPay ?? 'NONE';
  await db.transaction(async () => {
    await db.run(
      `UPDATE shifts SET work_date = ?, name = ?, start_min = ?, end_min = ?, ot_minutes = ?, holiday_pay = ?, color = ?, department = ?, notes = ?, updated_at = ?
       WHERE profile_id = ? AND id = ?`,
      [
        s.workDate,
        s.name.trim(),
        s.startMin,
        s.endMin,
        otMinutes,
        holidayPay,
        s.color,
        s.department ?? null,
        s.notes ?? null,
        now,
        profileId,
        id,
      ],
    );
    await db.run(
      'UPDATE station_assignments SET work_date = ? WHERE profile_id = ? AND shift_id = ?',
      [s.workDate, profileId, id],
    );
  });
}

export async function deleteShift(db: Db, profileId: string, id: string): Promise<void> {
  await db.transaction(async () => {
    await db.run('DELETE FROM station_assignments WHERE profile_id = ? AND shift_id = ?', [
      profileId,
      id,
    ]);
    await db.run('DELETE FROM shifts WHERE profile_id = ? AND id = ?', [profileId, id]);
  });
}

export function shiftHours(s: { startMin: number; endMin: number }): number {
  return shiftDurationMinutes(s.startMin, s.endMin) / 60;
}

export function dutyHours(s: { startMin: number; endMin: number; otMinutes?: number }): number {
  return (shiftDurationMinutes(s.startMin, s.endMin) + (s.otMinutes ?? 0)) / 60;
}
