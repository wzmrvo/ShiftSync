/// <reference types="node" />
import { createHash, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';

import { makePeriod } from '@/core/cutoffs';
import { toCentavos } from '@/core/money';
import { createEvent, listEvents } from '@/db/repos/events';
import { countHolidays, listHolidays } from '@/db/repos/holidays';
import {
  createAdjustment,
  finalizePayslip,
  getPayslip,
  listStatutorySettings,
  loadMonthlySummary,
  loadPayrollForPeriod,
  parsePayslipSnapshot,
  saveStatutoryOverride,
  updatePayslipReconciliation,
  upsertRate,
  upsertStatutorySetting,
} from '@/db/repos/payroll';
import {
  createProfile,
  deleteProfile,
  getSettings,
  listProfiles,
  saveSettings,
} from '@/db/repos/profiles';
import {
  createShift,
  createShiftFromTemplate,
  deleteShift,
  getShift,
  listShifts,
  listTemplates,
  updateShift,
  updateTemplate,
} from '@/db/repos/shifts';
import {
  listAssignmentsForShift,
  listStationHistory,
  listStationUsageStats,
  listStations,
  replaceShiftAssignments,
} from '@/db/repos/stations';
import { MIGRATIONS, migrate, SCHEMA_VERSION } from '@/db/schema';
import { setIdGenerator, type Db, type SqlValue } from '@/db/types';
import {
  createBackupPayload,
  restoreBackupPayload,
  validateBackupJson,
} from '@/services/backupCore';
import { refreshHolidaysOnline, seedBundledHolidays } from '@/services/holidays';
import { buildCutoffPayslipHtml, buildMonthlySummaryHtml } from '@/services/payslipHtml';
import { hashPin, verifyPin } from '@/services/pinCore';

const sha256 = async (input: string) =>
  createHash('sha256').update(input).digest('hex');

class NodeSqliteDb implements Db {
  private readonly raw: DatabaseSync;
  private txnDepth = 0;

  constructor() {
    this.raw = new DatabaseSync(':memory:');
  }

  async exec(sql: string): Promise<void> {
    this.raw.exec(sql);
  }

  async run(sql: string, params: SqlValue[] = []): Promise<{ changes: number }> {
    const res = this.raw.prepare(sql).run(...params);
    return { changes: Number(res.changes) };
  }

  async all<T>(sql: string, params: SqlValue[] = []): Promise<T[]> {
    return this.raw.prepare(sql).all(...params) as T[];
  }

  async first<T>(sql: string, params: SqlValue[] = []): Promise<T | null> {
    const row = this.raw.prepare(sql).get(...params);
    return (row as T | undefined) ?? null;
  }

  async transaction(fn: () => Promise<void>): Promise<void> {
    if (this.txnDepth > 0) {
      this.txnDepth++;
      try {
        await fn();
      } finally {
        this.txnDepth--;
      }
      return;
    }
    this.raw.exec('BEGIN IMMEDIATE');
    this.txnDepth = 1;
    try {
      await fn();
      this.raw.exec('COMMIT');
    } catch (e) {
      this.raw.exec('ROLLBACK');
      throw e;
    } finally {
      this.txnDepth = 0;
    }
  }
}

let db: NodeSqliteDb;

beforeEach(async () => {
  setIdGenerator(() => randomUUID());
  db = new NodeSqliteDb();
  await migrate(db);
});

describe('SQLite schema & v1->v4 migration', () => {
  it('migrates cleanly and is idempotent', async () => {
    const v1 = await db.first<{ user_version: number }>('PRAGMA user_version');
    expect(v1?.user_version).toBe(SCHEMA_VERSION);
    expect(SCHEMA_VERSION).toBe(4);
    const v2 = await migrate(db);
    expect(v2).toBe(SCHEMA_VERSION);
  });

  it('upgrades a v1 database through v4 preserving custom templates and updating untouched defaults', async () => {
    const legacyDb = new NodeSqliteDb();
    await legacyDb.exec('PRAGMA foreign_keys = ON;');
    await legacyDb.exec(MIGRATIONS[0]);
    await legacyDb.exec('PRAGMA user_version = 1;');
    const p = await createProfile(legacyDb, { name: 'Legacy User' });
    // Simulate legacy v1 default preset hours + one customized template
    await legacyDb.run(
      `UPDATE shift_templates SET start_min = 600, end_min = 960 WHERE profile_id = ? AND name = 'Mid'`,
      [p.id],
    );
    await legacyDb.run(
      `UPDATE shift_templates SET start_min = 960, end_min = 1320 WHERE profile_id = ? AND name = 'Closing'`,
      [p.id],
    );
    await legacyDb.run(
      `UPDATE shift_templates SET start_min = 1320, end_min = 240 WHERE profile_id = ? AND name = 'Graveyard'`,
      [p.id],
    );
    await legacyDb.run(
      `INSERT INTO shift_templates (id, profile_id, name, start_min, end_min, color, sort_order, created_at, updated_at)
       VALUES ('custom-tpl', ?, 'Mid', 660, 1020, '#000000', 9, '2026-12-01', '2026-12-01')`,
      [p.id],
    );
    await legacyDb.run(
      `INSERT INTO shifts (id, profile_id, work_date, name, start_min, end_min, color, created_at, updated_at)
       VALUES ('s1', ?, '2026-12-01', 'Opening', 360, 720, '#F59E0B', '2026-12-01', '2026-12-01')`,
      [p.id],
    );
    await legacyDb.run(
      `INSERT INTO statutory_settings (id, profile_id, effective_from, monthly_basis, created_at)
       VALUES ('st1', ?, '2026-12-01', 1000000, '2026-12-01')`,
      [p.id],
    );

    await migrate(legacyDb);
    const row = await getShift(legacyDb, p.id, 's1');
    expect(row?.otMinutes).toBe(0);
    expect(row?.holidayPay).toBe('NONE');
    const [stat] = await listStatutorySettings(legacyDb, p.id);
    expect(stat.sssSchedule).toBe('FIRST');
    expect(stat.philhealthSchedule).toBe('SECOND');
    expect(stat.pagibigSchedule).toBe('SECOND');

    const tpls = await listTemplates(legacyDb, p.id);
    expect(tpls.find((t) => t.name === 'Mid' && t.id !== 'custom-tpl')).toMatchObject({
      startMin: 720,
      endMin: 1080,
    });
    expect(tpls.find((t) => t.name === 'Closing')).toMatchObject({ startMin: 1080, endMin: 0 });
    expect(tpls.find((t) => t.name === 'Graveyard')).toMatchObject({ startMin: 0, endMin: 360 });
    expect(tpls.find((t) => t.id === 'custom-tpl')).toMatchObject({ startMin: 660, endMin: 1020 });
  });
});

describe('Profiles, isolation & default presets', () => {
  it('seeds 4 shift presets (6am/12pm/6pm/12am) and isolates records per profile', async () => {
    const p1 = await createProfile(db, { name: 'Juan', company: 'McDo', branch: 'North' });
    const p2 = await createProfile(db, { name: 'Maria', company: 'Jollibee' });

    const t1 = await listTemplates(db, p1.id);
    expect(
      t1.map((t) => ({ name: t.name, startMin: t.startMin, endMin: t.endMin })),
    ).toEqual([
      { name: 'Opening', startMin: 360, endMin: 720 },
      { name: 'Mid', startMin: 720, endMin: 1080 },
      { name: 'Closing', startMin: 1080, endMin: 0 },
      { name: 'Graveyard', startMin: 0, endMin: 360 },
    ]);

    await createShift(db, p1.id, {
      workDate: '2026-12-05',
      name: 'Opening',
      startMin: 360,
      endMin: 720,
      color: '#F59E0B',
    });
    await createEvent(db, p1.id, { date: '2026-12-05', title: 'Meeting' });

    expect(await listShifts(db, p2.id, '2026-12-01', '2026-12-31')).toHaveLength(0);
    expect(await listEvents(db, p2.id, '2026-12-01', '2026-12-31')).toHaveLength(0);

    await deleteProfile(db, p1.id);
    expect((await listProfiles(db)).map((p) => p.id)).toEqual([p2.id]);
    expect(await listShifts(db, p1.id, '2026-12-01', '2026-12-31')).toHaveLength(0);
  });

  it('persists profile settings independently', async () => {
    const p = await createProfile(db, { name: 'User' });
    await saveSettings(db, {
      profileId: p.id,
      theme: 'dark',
      shiftReminderMinutes: 30,
      paydayReminders: false,
      clockOutReminder: false,
    });
    const loaded = await getSettings(db, p.id);
    expect(loaded.theme).toBe('dark');
    expect(loaded.shiftReminderMinutes).toBe(30);
    expect(loaded.paydayReminders).toBe(false);
  });
});

describe('Duty days, presets & station duty counts', () => {
  it('keeps calendar shifts independent from preset edits, tracks OT/holidayPay and station counts', async () => {
    const p = await createProfile(db, { name: 'Crew' });
    const [opening] = await listTemplates(db, p.id);

    const shiftId = await createShiftFromTemplate(db, p.id, opening.id, '2026-12-25', 'DOUBLE_200');
    await replaceShiftAssignments(db, p.id, shiftId, '2026-12-25', [
      { department: 'SERVICE', stationName: 'Front Counter', startTime: '06:00', endTime: '09:00' },
      { department: 'PRODUCTION', stationName: 'Fries', startTime: '09:00', endTime: '12:00' },
    ]);

    await updateTemplate(db, p.id, opening.id, {
      name: 'Opening Revised',
      startMin: 7 * 60,
      endMin: 13 * 60,
      color: '#10B981',
    });

    const shift = await getShift(db, p.id, shiftId);
    expect(shift?.name).toBe('Opening');
    expect(shift?.startMin).toBe(360);
    expect(shift?.holidayPay).toBe('DOUBLE_200');

    await updateShift(db, p.id, shiftId, {
      workDate: '2026-12-25',
      name: 'Opening',
      startMin: 360,
      endMin: 720,
      otMinutes: 90,
      holidayPay: 'SPECIAL_30',
      color: '#F59E0B',
      department: 'SERVICE',
    });

    const updated = await getShift(db, p.id, shiftId);
    expect(updated?.otMinutes).toBe(90);
    expect(updated?.holidayPay).toBe('SPECIAL_30');

    const stations = await listStations(db, p.id);
    expect(stations.map((s) => s.name).sort()).toEqual(['Fries', 'Front Counter']);
    expect(await listAssignmentsForShift(db, p.id, shiftId)).toHaveLength(2);
    expect(await listStationHistory(db, p.id, 'PRODUCTION')).toHaveLength(1);
    const usage = await listStationUsageStats(db, p.id);
    expect(usage).toHaveLength(2);
    expect(usage[0].count).toBe(1);

    await deleteShift(db, p.id, shiftId);
    expect(await listAssignmentsForShift(db, p.id, shiftId)).toHaveLength(0);
  });
});

describe('Integrated Salary, Holiday Pay & Immutable Payslips', () => {
  it('computes holiday pay, OT, ND, statutory 50/50 split, and freezes payslips', async () => {
    const p = await createProfile(db, { name: 'Ana', company: 'Store', branch: 'Main' });
    await upsertRate(db, p.id, {
      effectiveFrom: '2026-12-01',
      regularRate: toCentavos(80),
      overtimeRate: toCentavos(100),
      nightDiffRate: toCentavos(8),
    });
    await upsertStatutorySetting(db, p.id, {
      effectiveFrom: '2026-12-01',
      monthlyBasis: toCentavos(15001),
      sssEnabled: true,
      philhealthEnabled: true,
      pagibigEnabled: true,
    });

    await createShift(db, p.id, {
      workDate: '2026-12-25',
      name: 'Graveyard',
      startMin: 22 * 60,
      endMin: 4 * 60,
      otMinutes: 60,
      holidayPay: 'DOUBLE_200',
      color: '#4F46E5',
    });
    await createShift(db, p.id, {
      workDate: '2026-12-05',
      name: 'Opening',
      startMin: 360,
      endMin: 720,
      color: '#D97706',
    });
    await createAdjustment(db, p.id, {
      periodKey: '2026-12-B',
      kind: 'EARNING',
      label: 'Meal Allowance',
      amount: toCentavos(200),
    });

    const pB = makePeriod(2026, 12, 'B');
    const payB = await loadPayrollForPeriod(db, p.id, pB);
    expect(payB.days).toHaveLength(1);
    expect(payB.totals.holidayDays).toBe(1);
    // 6h @ 80 = 480 + 480 (double) + 1h OT (100) + 7h ND (56) + 200 meal = 1316 gross
    expect(payB.totals.holidayPremium).toBe(toCentavos(480));
    expect(payB.totals.overtimePay).toBe(toCentavos(100));
    expect(payB.totals.nightDiffPay).toBe(toCentavos(56));
    expect(payB.grossPay).toBe(toCentavos(1316));

    const snap1 = await finalizePayslip(db, p.id, pB.key, payB, p);
    expect(snap1.version).toBe(1);

    // Later rate change must not affect saved payslip v1
    await upsertRate(db, p.id, {
      effectiveFrom: '2026-12-01',
      regularRate: toCentavos(120),
      overtimeRate: toCentavos(150),
      nightDiffRate: toCentavos(15),
    });
    const reloaded = await getPayslip(db, p.id, snap1.id);
    expect(parsePayslipSnapshot(reloaded!).payroll.netPay).toBe(payB.netPay);

    await updatePayslipReconciliation(db, p.id, snap1.id, toCentavos(900), 'Matched');
    const rec = await getPayslip(db, p.id, snap1.id);
    expect(rec?.actualReceived).toBe(toCentavos(900));

    await saveStatutoryOverride(db, p.id, '2026-12', {
      sss: toCentavos(700.01),
      philhealth: null,
      pagibig: null,
    });
    const monthly = await loadMonthlySummary(db, p.id, 2026, 12);
    const sssLine = monthly.statutoryLines.find((s) => s.key === 'sss')!;
    expect(sssLine.firstCutoff).toBe(toCentavos(700.01));
    expect(sssLine.secondCutoff).toBe(0);
    expect(sssLine.firstCutoff + sssLine.secondCutoff).toBe(toCentavos(700.01));

    // Custom per-agency schedules persist and allocate properly across cutoffs
    await upsertStatutorySetting(db, p.id, {
      effectiveFrom: '2026-12-01',
      monthlyBasis: toCentavos(10000),
      sssEnabled: true,
      philhealthEnabled: true,
      pagibigEnabled: true,
      sssSchedule: 'FIRST',
      philhealthSchedule: 'SPLIT',
      pagibigSchedule: 'SECOND',
    });
    const payA = await loadPayrollForPeriod(db, p.id, makePeriod(2026, 12, 'A'));
    expect(payA.statutory.find((s) => s.key === 'philhealth')!.cutoffAmount).toBe(toCentavos(125));
    expect(payA.statutory.find((s) => s.key === 'pagibig')!.cutoffAmount).toBe(0);

    const html = buildCutoffPayslipHtml(parsePayslipSnapshot(rec!), {
      version: 1,
      status: 'FINAL',
      actualReceived: rec?.actualReceived,
    });
    expect(html).toContain('Holiday Pay');
    expect(html).toContain('Double Pay');
    const monthlyHtml = buildMonthlySummaryHtml(p, monthly);
    expect(monthlyHtml).toContain('Monthly Summary');
  });
});

describe('Holidays offline cache & online refresh', () => {
  it('seeds bundled 2026-2027 holidays offline and merges online updates cleanly', async () => {
    await seedBundledHolidays(db);
    const dec2026 = await listHolidays(db, '2026-12-01', '2026-12-31');
    expect(dec2026.some((h) => h.date === '2026-12-25' && h.type === 'REGULAR')).toBe(true);
    const beforeCount = await countHolidays(db);

    const failFetch = (async () => {
      throw new Error('Offline');
    }) as unknown as typeof fetch;
    const failRes = await refreshHolidaysOnline(db, [2026], failFetch);
    expect(failRes.ok).toBe(false);
    expect(await countHolidays(db)).toBe(beforeCount);

    const okFetch = (async () => ({
      ok: true,
      json: async () => [{ date: '2028-01-01', localName: "New Year's Day", types: ['Public'] }],
    })) as unknown as typeof fetch;
    const okRes = await refreshHolidaysOnline(db, [2028], okFetch);
    expect(okRes.ok).toBe(true);
    expect(await countHolidays(db)).toBe(beforeCount + 1);
  });
});

describe('PIN hashing & Local Backup/Restore', () => {
  it('hashes/verifies PINs and round-trips full backup with checksum verification', async () => {
    const hash = await hashPin('1234', 'salt-abc', sha256);
    expect(await verifyPin('1234', hash, 'salt-abc', sha256)).toBe(true);
    expect(await verifyPin('9999', hash, 'salt-abc', sha256)).toBe(false);

    const p = await createProfile(db, { name: '<script>x</script>Backup User' });
    await createShift(db, p.id, {
      workDate: '2026-12-24',
      name: 'Mid',
      startMin: 600,
      endMin: 960,
      otMinutes: 60,
      holidayPay: 'SPECIAL_30',
      color: '#059669',
    });

    const payload = await createBackupPayload(db, 'all', sha256);
    const json = JSON.stringify(payload);
    const valid = await validateBackupJson(json, sha256);
    expect(valid.tables.profiles).toHaveLength(1);

    await expect(
      validateBackupJson(json.replace('Backup User', 'Tampered'), sha256),
    ).rejects.toThrow(/checksum mismatch/);

    await deleteProfile(db, p.id);
    const restored = await restoreBackupPayload(db, valid, 'replace_all');
    expect(restored.profilesRestored).toBe(1);
    const restoredShifts = await listShifts(db, p.id, '2026-12-01', '2026-12-31');
    expect(restoredShifts).toHaveLength(1);
    expect(restoredShifts[0].holidayPay).toBe('SPECIAL_30');

    const pay = await loadPayrollForPeriod(db, p.id, makePeriod(2026, 12, 'B'));
    const html = buildCutoffPayslipHtml({
      profile: (await listProfiles(db))[0],
      payroll: pay,
      finalizedAt: '2026-12-24T00:00:00Z',
    });
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });
});
