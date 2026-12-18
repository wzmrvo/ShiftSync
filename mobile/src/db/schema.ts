import type { Db } from './types';

/**
 * Ordered schema migrations. Never edit a shipped migration — append a new one.
 * Version is tracked with PRAGMA user_version.
 */
export const MIGRATIONS: string[] = [
  /* v1 */ `
  CREATE TABLE app_meta (key TEXT PRIMARY KEY NOT NULL, value TEXT);

  CREATE TABLE profiles (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    employee_no TEXT,
    company TEXT,
    branch TEXT,
    position TEXT,
    pin_hash TEXT,
    pin_salt TEXT,
    color TEXT NOT NULL DEFAULT '#2563EB',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE profile_settings (
    profile_id TEXT PRIMARY KEY NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    theme TEXT NOT NULL DEFAULT 'system' CHECK (theme IN ('system','light','dark')),
    shift_reminder_minutes INTEGER,
    payday_reminders INTEGER NOT NULL DEFAULT 1,
    clock_out_reminder INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE shift_templates (
    id TEXT PRIMARY KEY NOT NULL,
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    start_min INTEGER NOT NULL CHECK (start_min BETWEEN 0 AND 1439),
    end_min INTEGER NOT NULL CHECK (end_min BETWEEN 0 AND 1439),
    color TEXT NOT NULL,
    description TEXT,
    department TEXT CHECK (department IN ('SERVICE','PRODUCTION')),
    sort_order INTEGER NOT NULL DEFAULT 0,
    archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX idx_templates_profile ON shift_templates(profile_id);

  CREATE TABLE shifts (
    id TEXT PRIMARY KEY NOT NULL,
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    work_date TEXT NOT NULL,
    template_id TEXT REFERENCES shift_templates(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    start_min INTEGER NOT NULL CHECK (start_min BETWEEN 0 AND 1439),
    end_min INTEGER NOT NULL CHECK (end_min BETWEEN 0 AND 1439),
    color TEXT NOT NULL,
    department TEXT CHECK (department IN ('SERVICE','PRODUCTION')),
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX idx_shifts_profile_date ON shifts(profile_id, work_date);

  CREATE TABLE stations (
    id TEXT PRIMARY KEY NOT NULL,
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    department TEXT NOT NULL CHECK (department IN ('SERVICE','PRODUCTION')),
    archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    UNIQUE (profile_id, name, department)
  );

  CREATE TABLE attendance (
    id TEXT PRIMARY KEY NOT NULL,
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    shift_id TEXT UNIQUE REFERENCES shifts(id) ON DELETE SET NULL,
    work_date TEXT NOT NULL,
    scheduled_start TEXT,
    scheduled_end TEXT,
    shift_label TEXT,
    clock_in TEXT NOT NULL,
    clock_out TEXT,
    source TEXT NOT NULL CHECK (source IN ('CLOCK','MANUAL')),
    ot_override_minutes INTEGER,
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX idx_attendance_profile_date ON attendance(profile_id, work_date);

  CREATE TABLE attendance_history (
    id TEXT PRIMARY KEY NOT NULL,
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    attendance_id TEXT NOT NULL,
    action TEXT NOT NULL CHECK (action IN ('CREATE','UPDATE','DELETE','CLOCK_IN','CLOCK_OUT')),
    before_json TEXT,
    after_json TEXT,
    reason TEXT,
    changed_at TEXT NOT NULL
  );
  CREATE INDEX idx_att_history ON attendance_history(attendance_id, changed_at);

  CREATE TABLE station_assignments (
    id TEXT PRIMARY KEY NOT NULL,
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    shift_id TEXT REFERENCES shifts(id) ON DELETE SET NULL,
    attendance_id TEXT REFERENCES attendance(id) ON DELETE SET NULL,
    work_date TEXT NOT NULL,
    department TEXT NOT NULL CHECK (department IN ('SERVICE','PRODUCTION')),
    station_name TEXT NOT NULL,
    start_time TEXT,
    end_time TEXT,
    notes TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX idx_assign_shift ON station_assignments(shift_id);
  CREATE INDEX idx_assign_profile_date ON station_assignments(profile_id, work_date);

  CREATE TABLE custom_events (
    id TEXT PRIMARY KEY NOT NULL,
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    title TEXT NOT NULL,
    notes TEXT,
    color TEXT NOT NULL DEFAULT '#7C3AED',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX idx_events_profile_date ON custom_events(profile_id, date);

  CREATE TABLE holidays (
    date TEXT NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('REGULAR','SPECIAL_NON_WORKING','SPECIAL_WORKING','OTHER')),
    source TEXT NOT NULL,
    fetched_at TEXT NOT NULL,
    PRIMARY KEY (date, name)
  );

  CREATE TABLE pay_rates (
    id TEXT PRIMARY KEY NOT NULL,
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    effective_from TEXT NOT NULL,
    regular_rate INTEGER NOT NULL CHECK (regular_rate >= 0),
    overtime_rate INTEGER NOT NULL CHECK (overtime_rate >= 0),
    night_diff_rate INTEGER NOT NULL CHECK (night_diff_rate >= 0),
    created_at TEXT NOT NULL,
    UNIQUE (profile_id, effective_from)
  );

  CREATE TABLE statutory_settings (
    id TEXT PRIMARY KEY NOT NULL,
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    effective_from TEXT NOT NULL,
    monthly_basis INTEGER NOT NULL CHECK (monthly_basis >= 0),
    sss_enabled INTEGER NOT NULL DEFAULT 1,
    philhealth_enabled INTEGER NOT NULL DEFAULT 1,
    pagibig_enabled INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    UNIQUE (profile_id, effective_from)
  );

  CREATE TABLE statutory_overrides (
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    month TEXT NOT NULL,
    sss INTEGER,
    philhealth INTEGER,
    pagibig INTEGER,
    note TEXT,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (profile_id, month)
  );

  CREATE TABLE payroll_adjustments (
    id TEXT PRIMARY KEY NOT NULL,
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    period_key TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('EARNING','DEDUCTION')),
    label TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount >= 0),
    work_date TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX idx_adjust_period ON payroll_adjustments(profile_id, period_key);

  CREATE TABLE payslips (
    id TEXT PRIMARY KEY NOT NULL,
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    period_key TEXT NOT NULL,
    version INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('FINAL','SUPERSEDED')),
    gross INTEGER NOT NULL,
    deductions INTEGER NOT NULL,
    net INTEGER NOT NULL,
    actual_received INTEGER,
    snapshot_json TEXT NOT NULL,
    notes TEXT,
    finalized_at TEXT NOT NULL,
    UNIQUE (profile_id, period_key, version)
  );
  `,
  /* v2 */ `
  ALTER TABLE shifts ADD COLUMN ot_minutes INTEGER NOT NULL DEFAULT 0 CHECK (ot_minutes >= 0);
  ALTER TABLE shifts ADD COLUMN holiday_pay TEXT NOT NULL DEFAULT 'NONE' CHECK (holiday_pay IN ('NONE','SPECIAL_30','DOUBLE_200'));
  `,
  /* v3 */ `
  ALTER TABLE statutory_settings ADD COLUMN sss_schedule TEXT NOT NULL DEFAULT 'FIRST' CHECK (sss_schedule IN ('FIRST','SECOND','SPLIT'));
  ALTER TABLE statutory_settings ADD COLUMN philhealth_schedule TEXT NOT NULL DEFAULT 'SECOND' CHECK (philhealth_schedule IN ('FIRST','SECOND','SPLIT'));
  ALTER TABLE statutory_settings ADD COLUMN pagibig_schedule TEXT NOT NULL DEFAULT 'SECOND' CHECK (pagibig_schedule IN ('FIRST','SECOND','SPLIT'));
  `,
  /* v4 */ `
  UPDATE shift_templates SET start_min = 720, end_min = 1080 WHERE name = 'Mid' AND start_min = 600 AND end_min = 960;
  UPDATE shift_templates SET start_min = 1080, end_min = 0 WHERE name = 'Closing' AND start_min = 960 AND end_min = 1320;
  UPDATE shift_templates SET start_min = 0, end_min = 360 WHERE name = 'Graveyard' AND start_min = 1320 AND end_min = 240;
  `,
];

export const SCHEMA_VERSION = MIGRATIONS.length;

/** All profile-owned tables, in dependency-safe insert order (used by backup/restore). */
export const PROFILE_TABLES = [
  'profiles',
  'profile_settings',
  'shift_templates',
  'shifts',
  'stations',
  'station_assignments',
  'custom_events',
  'pay_rates',
  'statutory_settings',
  'statutory_overrides',
  'payroll_adjustments',
  'payslips',
] as const;

export async function migrate(db: Db): Promise<number> {
  await db.exec('PRAGMA foreign_keys = ON;');
  const row = await db.first<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  if (current > SCHEMA_VERSION) {
    throw new Error(
      `Database version ${current} is newer than this app supports (${SCHEMA_VERSION}). Update ShiftSync.`,
    );
  }
  for (let v = current; v < SCHEMA_VERSION; v++) {
    await db.transaction(async () => {
      await db.exec(MIGRATIONS[v]);
      await db.exec(`PRAGMA user_version = ${v + 1}`);
    });
  }
  return SCHEMA_VERSION;
}
