import * as Crypto from 'expo-crypto';
import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';

import { seedBundledHolidays } from '@/services/holidays';
import { createProfile, getMeta, listProfiles, setMeta } from './repos/profiles';
import { migrate } from './schema';
import { setIdGenerator, type Db, type SqlValue } from './types';

type SqliteExecutor = Pick<
  SQLite.SQLiteDatabase,
  'execAsync' | 'runAsync' | 'getAllAsync' | 'getFirstAsync'
>;

class ExpoSqliteDb implements Db {
  private readonly raw: SQLite.SQLiteDatabase;
  private activeTxn: SqliteExecutor | null = null;
  private mutex: Promise<void> = Promise.resolve();

  constructor(raw: SQLite.SQLiteDatabase) {
    this.raw = raw;
  }

  private get target(): SqliteExecutor {
    return this.activeTxn ?? this.raw;
  }

  async exec(sql: string): Promise<void> {
    await this.target.execAsync(sql);
  }

  async run(sql: string, params: SqlValue[] = []): Promise<{ changes: number }> {
    const res = await this.target.runAsync(sql, params);
    return { changes: res.changes };
  }

  async all<T>(sql: string, params: SqlValue[] = []): Promise<T[]> {
    return this.target.getAllAsync<T>(sql, params);
  }

  async first<T>(sql: string, params: SqlValue[] = []): Promise<T | null> {
    return this.target.getFirstAsync<T>(sql, params);
  }

  async transaction(fn: () => Promise<void>): Promise<void> {
    // Re-entrant call inside an already open transaction
    if (this.activeTxn) {
      await fn();
      return;
    }

    // Serialize top-level transactions so concurrent calls never collide
    let release!: () => void;
    const prev = this.mutex;
    this.mutex = new Promise<void>((resolve) => {
      release = resolve;
    });

    await prev;
    try {
      if (Platform.OS === 'web') {
        await this.raw.withTransactionAsync(async () => {
          this.activeTxn = this.raw;
          try {
            await fn();
          } finally {
            this.activeTxn = null;
          }
        });
      } else {
        await this.raw.withExclusiveTransactionAsync(async (txn) => {
          this.activeTxn = txn;
          try {
            await fn();
          } finally {
            this.activeTxn = null;
          }
        });
      }
    } finally {
      release();
    }
  }
}

let dbPromise: Promise<Db> | null = null;

async function initDb(): Promise<Db> {
  setIdGenerator(() => Crypto.randomUUID());
  const raw = await SQLite.openDatabaseAsync('shiftsync.db');
  const db = new ExpoSqliteDb(raw);
  await migrate(db);
  await seedBundledHolidays(db);

  const profiles = await listProfiles(db);
  let activeId = await getMeta(db, 'active_profile_id');
  if (profiles.length === 0) {
    const def = await createProfile(db, { name: 'My Profile', color: '#2563EB' });
    activeId = def.id;
    await setMeta(db, 'active_profile_id', def.id);
  } else if (!activeId || !profiles.some((p) => p.id === activeId)) {
    activeId = profiles[0].id;
    await setMeta(db, 'active_profile_id', activeId);
  }

  return db;
}

export function getDb(): Promise<Db> {
  if (!dbPromise) {
    dbPromise = initDb().catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}
