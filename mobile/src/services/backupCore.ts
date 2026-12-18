import { PROFILE_TABLES, SCHEMA_VERSION } from '@/db/schema';
import { nowIso, type Db, type SqlValue } from '@/db/types';
import type { Sha256Fn } from './pinCore';

export type ProfileTableName = (typeof PROFILE_TABLES)[number];

export interface ShiftSyncBackup {
  app: 'ShiftSync';
  formatVersion: 1;
  schemaVersion: number;
  exportedAt: string;
  scope: 'all' | string;
  tables: Record<ProfileTableName, Record<string, SqlValue>[]>;
  checksum: string;
}

function canonicalTablesJson(tables: Record<ProfileTableName, Record<string, SqlValue>[]>): string {
  const ordered: Record<string, Record<string, SqlValue>[]> = {};
  for (const t of PROFILE_TABLES) {
    ordered[t] = tables[t] ?? [];
  }
  return JSON.stringify(ordered);
}

export async function createBackupPayload(
  db: Db,
  scope: 'all' | string,
  sha256: Sha256Fn,
): Promise<ShiftSyncBackup> {
  const tables = {} as Record<ProfileTableName, Record<string, SqlValue>[]>;
  for (const table of PROFILE_TABLES) {
    if (scope === 'all') {
      tables[table] = await db.all<Record<string, SqlValue>>(`SELECT * FROM ${table}`);
    } else if (table === 'profiles') {
      tables[table] = await db.all<Record<string, SqlValue>>(
        'SELECT * FROM profiles WHERE id = ?',
        [scope],
      );
    } else {
      tables[table] = await db.all<Record<string, SqlValue>>(
        `SELECT * FROM ${table} WHERE profile_id = ?`,
        [scope],
      );
    }
  }
  const checksum = await sha256(canonicalTablesJson(tables));
  return {
    app: 'ShiftSync',
    formatVersion: 1,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: nowIso(),
    scope,
    tables,
    checksum,
  };
}

export async function validateBackupJson(
  rawJson: string,
  sha256: Sha256Fn,
): Promise<ShiftSyncBackup> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Selected file is not valid JSON.');
  }
  const b = parsed as Partial<ShiftSyncBackup>;
  if (!b || b.app !== 'ShiftSync' || b.formatVersion !== 1) {
    throw new Error('Not a valid ShiftSync backup file.');
  }
  if (typeof b.schemaVersion !== 'number' || b.schemaVersion > SCHEMA_VERSION) {
    throw new Error(
      `Backup schema version (${String(b.schemaVersion)}) is newer than this app supports (${SCHEMA_VERSION}).`,
    );
  }
  if (!b.tables || typeof b.tables !== 'object') {
    throw new Error('Backup file is missing table data.');
  }
  for (const t of PROFILE_TABLES) {
    if (!Array.isArray(b.tables[t])) {
      throw new Error(`Backup file is missing table "${t}".`);
    }
  }
  const expected = await sha256(canonicalTablesJson(b.tables));
  if (b.checksum !== expected) {
    throw new Error('Backup checksum mismatch — file may be corrupted or modified.');
  }
  return b as ShiftSyncBackup;
}

export async function restoreBackupPayload(
  db: Db,
  backup: ShiftSyncBackup,
  mode: 'merge' | 'replace_all',
): Promise<{ profilesRestored: number; rowsRestored: number }> {
  let rowsRestored = 0;

  await db.transaction(async () => {
    if (mode === 'replace_all') {
      for (const table of [...PROFILE_TABLES].reverse()) {
        await db.run(`DELETE FROM ${table}`);
      }
    } else {
      const profileIds = (backup.tables.profiles ?? [])
        .map((r) => r.id)
        .filter((x): x is string => typeof x === 'string');
      for (const pid of profileIds) {
        await db.run('DELETE FROM profiles WHERE id = ?', [pid]);
      }
    }

    for (const table of PROFILE_TABLES) {
      const rows = backup.tables[table] ?? [];
      for (const row of rows) {
        const cols = Object.keys(row);
        if (cols.length === 0) continue;
        for (const c of cols) {
          if (!/^[a-z_]+$/.test(c)) throw new Error(`Invalid column "${c}" in backup.`);
        }
        const placeholders = cols.map(() => '?').join(', ');
        const values = cols.map((c) => row[c] ?? null);
        await db.run(
          `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`,
          values,
        );
        rowsRestored++;
      }
    }
  });

  return {
    profilesRestored: backup.tables.profiles.length,
    rowsRestored,
  };
}
