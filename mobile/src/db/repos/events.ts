import { isValidDate, type DateStr } from '@/core/time';

import { newId, nowIso, type Db } from '../types';

export interface CustomEvent {
  id: string;
  profileId: string;
  date: DateStr;
  title: string;
  notes: string | null;
  color: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomEventInput {
  date: DateStr;
  title: string;
  notes?: string | null;
  color?: string;
}

const cleanOpt = (s: string | null | undefined): string | null => {
  const t = (s ?? '').trim();
  return t === '' ? null : t;
};

export function validateEvent(input: CustomEventInput): string | null {
  if (!isValidDate(input.date)) return 'Invalid date.';
  if (!input.title || !input.title.trim()) return 'Event title is required.';
  if (input.title.trim().length > 80) return 'Title must be 80 characters or fewer.';
  return null;
}

const SELECT = `SELECT id, profile_id AS profileId, date, title, notes, color,
  created_at AS createdAt, updated_at AS updatedAt FROM custom_events`;

export async function listEvents(
  db: Db,
  profileId: string,
  from: DateStr,
  to: DateStr,
): Promise<CustomEvent[]> {
  return db.all<CustomEvent>(
    `${SELECT} WHERE profile_id = ? AND date BETWEEN ? AND ? ORDER BY date, created_at`,
    [profileId, from, to],
  );
}

export async function getEvent(
  db: Db,
  profileId: string,
  id: string,
): Promise<CustomEvent | null> {
  return db.first<CustomEvent>(`${SELECT} WHERE profile_id = ? AND id = ?`, [profileId, id]);
}

export async function createEvent(
  db: Db,
  profileId: string,
  input: CustomEventInput,
): Promise<string> {
  const err = validateEvent(input);
  if (err) throw new Error(err);
  const id = newId();
  const now = nowIso();
  await db.run(
    `INSERT INTO custom_events (id, profile_id, date, title, notes, color, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, profileId, input.date, input.title.trim(), cleanOpt(input.notes), input.color ?? '#7C3AED', now, now],
  );
  return id;
}

export async function updateEvent(
  db: Db,
  profileId: string,
  id: string,
  input: CustomEventInput,
): Promise<void> {
  const err = validateEvent(input);
  if (err) throw new Error(err);
  await db.run(
    `UPDATE custom_events SET date = ?, title = ?, notes = ?, color = ?, updated_at = ?
     WHERE profile_id = ? AND id = ?`,
    [input.date, input.title.trim(), cleanOpt(input.notes), input.color ?? '#7C3AED', nowIso(), profileId, id],
  );
}

export async function deleteEvent(db: Db, profileId: string, id: string): Promise<void> {
  await db.run('DELETE FROM custom_events WHERE profile_id = ? AND id = ?', [profileId, id]);
}
