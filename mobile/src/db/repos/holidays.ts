import type { DateStr } from '@/core/time';

import { nowIso, type Db } from '../types';
import { getMeta } from './profiles';

export type HolidayType = 'REGULAR' | 'SPECIAL_NON_WORKING' | 'SPECIAL_WORKING' | 'OTHER';

export interface Holiday {
  date: DateStr;
  name: string;
  type: HolidayType;
  source: string;
  fetchedAt: string;
}

export interface HolidayInput {
  date: DateStr;
  name: string;
  type: HolidayType;
  source: string;
}

export function holidayTypeLabel(type: HolidayType): string {
  switch (type) {
    case 'REGULAR':
      return 'Regular Holiday';
    case 'SPECIAL_NON_WORKING':
      return 'Special Non-Working';
    case 'SPECIAL_WORKING':
      return 'Special Working';
    default:
      return 'Holiday';
  }
}

export async function listHolidays(db: Db, from: DateStr, to: DateStr): Promise<Holiday[]> {
  return db.all<Holiday>(
    `SELECT date, name, type, source, fetched_at AS fetchedAt
     FROM holidays WHERE date BETWEEN ? AND ? ORDER BY date, name`,
    [from, to],
  );
}

export async function listHolidaysForYear(db: Db, year: number): Promise<Holiday[]> {
  return listHolidays(db, `${year}-01-01`, `${year}-12-31`);
}

export async function getNextHoliday(db: Db, fromDate: DateStr): Promise<Holiday | null> {
  return db.first<Holiday>(
    `SELECT date, name, type, source, fetched_at AS fetchedAt
     FROM holidays WHERE date >= ? ORDER BY date, name LIMIT 1`,
    [fromDate],
  );
}

export async function countHolidays(db: Db): Promise<number> {
  const row = await db.first<{ c: number }>('SELECT COUNT(*) AS c FROM holidays');
  return row?.c ?? 0;
}

export async function getLastHolidaySync(db: Db): Promise<string | null> {
  return getMeta(db, 'holidays_last_sync');
}

export async function upsertHolidays(
  db: Db,
  items: HolidayInput[],
  overwriteExisting = true,
): Promise<number> {
  if (items.length === 0) return 0;
  const now = nowIso();
  await db.transaction(async () => {
    for (const h of items) {
      if (overwriteExisting) {
        await db.run(
          `INSERT INTO holidays (date, name, type, source, fetched_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(date, name) DO UPDATE SET
             type = excluded.type,
             source = excluded.source,
             fetched_at = excluded.fetched_at`,
          [h.date, h.name.trim(), h.type, h.source, now],
        );
      } else {
        await db.run(
          `INSERT OR IGNORE INTO holidays (date, name, type, source, fetched_at)
           VALUES (?, ?, ?, ?, ?)`,
          [h.date, h.name.trim(), h.type, h.source, now],
        );
      }
    }
  });
  return items.length;
}
