import { bool, newId, nowIso, type Db } from '../types';

export interface Profile {
  id: string;
  name: string;
  employeeNo: string | null;
  company: string | null;
  branch: string | null;
  position: string | null;
  color: string;
  hasPin: boolean;
  createdAt: string;
}

export interface ProfileSettings {
  profileId: string;
  theme: 'system' | 'light' | 'dark';
  shiftReminderMinutes: number | null;
  paydayReminders: boolean;
  clockOutReminder: boolean;
}

export interface ProfileInput {
  name: string;
  employeeNo?: string | null;
  company?: string | null;
  branch?: string | null;
  position?: string | null;
  color?: string;
}

export const DEFAULT_TEMPLATES = [
  { name: 'Opening', startMin: 6 * 60, endMin: 12 * 60, color: '#D97706' },
  { name: 'Mid', startMin: 12 * 60, endMin: 18 * 60, color: '#059669' },
  { name: 'Closing', startMin: 18 * 60, endMin: 0, color: '#2563EB' },
  { name: 'Graveyard', startMin: 0, endMin: 6 * 60, color: '#4F46E5' },
] as const;

const SELECT = `SELECT id, name, employee_no AS employeeNo, company, branch, position, color,
  (pin_hash IS NOT NULL) AS hasPin, created_at AS createdAt FROM profiles`;

type Row = Omit<Profile, 'hasPin'> & { hasPin: number };
const map = (r: Row): Profile => ({ ...r, hasPin: bool(r.hasPin) });

const clean = (s: string | null | undefined) => {
  const t = (s ?? '').trim();
  return t === '' ? null : t;
};

export function validateProfile(input: ProfileInput): string | null {
  if (!input.name || input.name.trim().length === 0) return 'Name is required.';
  if (input.name.trim().length > 60) return 'Name must be 60 characters or fewer.';
  return null;
}

export async function listProfiles(db: Db): Promise<Profile[]> {
  return (await db.all<Row>(`${SELECT} ORDER BY created_at`)).map(map);
}

export async function getProfile(db: Db, id: string): Promise<Profile | null> {
  const r = await db.first<Row>(`${SELECT} WHERE id = ?`, [id]);
  return r ? map(r) : null;
}

/** Creates a profile with default settings and the four confirmed shift presets. */
export async function createProfile(db: Db, input: ProfileInput): Promise<Profile> {
  const err = validateProfile(input);
  if (err) throw new Error(err);
  const id = newId();
  const now = nowIso();
  await db.transaction(async () => {
    await db.run(
      `INSERT INTO profiles (id, name, employee_no, company, branch, position, color, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, input.name.trim(), clean(input.employeeNo), clean(input.company), clean(input.branch),
        clean(input.position), input.color ?? '#2563EB', now, now],
    );
    await db.run(
      `INSERT INTO profile_settings (profile_id, shift_reminder_minutes, updated_at) VALUES (?, 60, ?)`,
      [id, now],
    );
    let order = 0;
    for (const t of DEFAULT_TEMPLATES) {
      await db.run(
        `INSERT INTO shift_templates (id, profile_id, name, start_min, end_min, color, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [newId(), id, t.name, t.startMin, t.endMin, t.color, order++, now, now],
      );
    }
  });
  return (await getProfile(db, id))!;
}

export async function updateProfile(db: Db, id: string, input: ProfileInput): Promise<void> {
  const err = validateProfile(input);
  if (err) throw new Error(err);
  await db.run(
    `UPDATE profiles SET name = ?, employee_no = ?, company = ?, branch = ?, position = ?, color = ?, updated_at = ?
     WHERE id = ?`,
    [input.name.trim(), clean(input.employeeNo), clean(input.company), clean(input.branch),
      clean(input.position), input.color ?? '#2563EB', nowIso(), id],
  );
}

/** Deletes a profile and (via ON DELETE CASCADE) every record it owns. */
export async function deleteProfile(db: Db, id: string): Promise<void> {
  await db.run('DELETE FROM profiles WHERE id = ?', [id]);
}

export async function setProfilePin(db: Db, id: string, hash: string | null, salt: string | null) {
  await db.run('UPDATE profiles SET pin_hash = ?, pin_salt = ?, updated_at = ? WHERE id = ?', [hash, salt, nowIso(), id]);
}

export async function getPinData(db: Db, id: string) {
  return db.first<{ hash: string | null; salt: string | null }>(
    'SELECT pin_hash AS hash, pin_salt AS salt FROM profiles WHERE id = ?',
    [id],
  );
}

export async function getSettings(db: Db, profileId: string): Promise<ProfileSettings> {
  const r = await db.first<{
    theme: ProfileSettings['theme'];
    shiftReminderMinutes: number | null;
    paydayReminders: number;
    clockOutReminder: number;
  }>(
    `SELECT theme, shift_reminder_minutes AS shiftReminderMinutes, payday_reminders AS paydayReminders,
     clock_out_reminder AS clockOutReminder FROM profile_settings WHERE profile_id = ?`,
    [profileId],
  );
  return {
    profileId,
    theme: r?.theme ?? 'system',
    shiftReminderMinutes: r ? r.shiftReminderMinutes : 60,
    paydayReminders: r ? bool(r.paydayReminders) : true,
    clockOutReminder: r ? bool(r.clockOutReminder) : true,
  };
}

export async function saveSettings(db: Db, s: ProfileSettings): Promise<void> {
  await db.run(
    `INSERT INTO profile_settings (profile_id, theme, shift_reminder_minutes, payday_reminders, clock_out_reminder, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(profile_id) DO UPDATE SET theme = excluded.theme,
       shift_reminder_minutes = excluded.shift_reminder_minutes,
       payday_reminders = excluded.payday_reminders,
       clock_out_reminder = excluded.clock_out_reminder,
       updated_at = excluded.updated_at`,
    [s.profileId, s.theme, s.shiftReminderMinutes, s.paydayReminders ? 1 : 0, s.clockOutReminder ? 1 : 0, nowIso()],
  );
}

export async function getMeta(db: Db, key: string): Promise<string | null> {
  const r = await db.first<{ value: string | null }>('SELECT value FROM app_meta WHERE key = ?', [key]);
  return r?.value ?? null;
}

export async function setMeta(db: Db, key: string, value: string | null): Promise<void> {
  await db.run(
    'INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, value],
  );
}
