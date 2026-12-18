import { makePeriod, parsePeriodKey, type PayPeriod } from '@/core/cutoffs';
import type { Centavos } from '@/core/money';
import {
  DEFAULT_STATUTORY_SCHEDULES,
  computePayroll,
  type DeductionSchedule,
  type PayRate,
  type PayrollAdjustment,
  type PayrollDayInput,
  type PayrollResult,
  type StatutoryOverride,
  type StatutorySetting,
} from '@/core/payroll';
import { isValidDate, type DateStr } from '@/core/time';

import { bool, newId, nowIso, type Db } from '../types';
import type { Profile } from './profiles';
import { listShifts } from './shifts';
import { listAssignmentsInRange } from './stations';

export interface PayRateRow extends PayRate {
  id: string;
  profileId: string;
  createdAt: string;
}

export interface StatutorySettingRow extends StatutorySetting {
  id: string;
  profileId: string;
  sssSchedule: DeductionSchedule;
  philhealthSchedule: DeductionSchedule;
  pagibigSchedule: DeductionSchedule;
  createdAt: string;
}

export interface StatutoryOverrideRow extends StatutoryOverride {
  profileId: string;
  month: string;
  note: string | null;
  updatedAt: string;
}

export interface PayrollAdjustmentRow extends PayrollAdjustment {
  profileId: string;
  periodKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface PayslipSnapshotData {
  profile: {
    id: string;
    name: string;
    employeeNo: string | null;
    company: string | null;
    branch: string | null;
    position: string | null;
  };
  payroll: PayrollResult;
  finalizedAt: string;
}

export interface PayslipRecord {
  id: string;
  profileId: string;
  periodKey: string;
  version: number;
  status: 'FINAL' | 'SUPERSEDED';
  gross: Centavos;
  deductions: Centavos;
  net: Centavos;
  actualReceived: Centavos | null;
  snapshotJson: string;
  notes: string | null;
  finalizedAt: string;
}

export interface MonthlySummaryResult {
  year: number;
  month: number;
  periodA: PayrollResult;
  periodB: PayrollResult;
  daysWorked: number;
  holidayDays: number;
  workedMinutes: number;
  regularMinutes: number;
  overtimeMinutes: number;
  nightDiffMinutes: number;
  regularPay: Centavos;
  holidayPremium: Centavos;
  overtimePay: Centavos;
  nightDiffPay: Centavos;
  otherEarningsTotal: Centavos;
  otherDeductionsTotal: Centavos;
  statutoryLines: {
    key: 'sss' | 'philhealth' | 'pagibig';
    label: string;
    firstCutoff: Centavos;
    secondCutoff: Centavos;
    monthlyTotal: Centavos;
    basis: string;
    source: string;
    overridden: boolean;
  }[];
  statutoryTotal: Centavos;
  grossPay: Centavos;
  totalDeductions: Centavos;
  netPay: Centavos;
}

const cleanOpt = (s: string | null | undefined): string | null => {
  const t = (s ?? '').trim();
  return t === '' ? null : t;
};

/* ---------------- Pay Rates ---------------- */

export async function listRates(db: Db, profileId: string): Promise<PayRateRow[]> {
  return db.all<PayRateRow>(
    `SELECT id, profile_id AS profileId, effective_from AS effectiveFrom,
     regular_rate AS regularRate, overtime_rate AS overtimeRate,
     night_diff_rate AS nightDiffRate, created_at AS createdAt
     FROM pay_rates WHERE profile_id = ? ORDER BY effective_from DESC`,
    [profileId],
  );
}

export async function upsertRate(
  db: Db,
  profileId: string,
  rate: PayRate,
): Promise<string> {
  if (!isValidDate(rate.effectiveFrom)) throw new Error('Invalid effective date.');
  if (rate.regularRate < 0 || rate.overtimeRate < 0 || rate.nightDiffRate < 0) {
    throw new Error('Pay rates cannot be negative.');
  }
  const existing = await db.first<{ id: string }>(
    'SELECT id FROM pay_rates WHERE profile_id = ? AND effective_from = ?',
    [profileId, rate.effectiveFrom],
  );
  const id = existing?.id ?? newId();
  const now = nowIso();
  await db.run(
    `INSERT INTO pay_rates (id, profile_id, effective_from, regular_rate, overtime_rate, night_diff_rate, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(profile_id, effective_from) DO UPDATE SET
       regular_rate = excluded.regular_rate,
       overtime_rate = excluded.overtime_rate,
       night_diff_rate = excluded.night_diff_rate`,
    [
      id,
      profileId,
      rate.effectiveFrom,
      Math.round(rate.regularRate),
      Math.round(rate.overtimeRate),
      Math.round(rate.nightDiffRate),
      now,
    ],
  );
  return id;
}

export async function deleteRate(db: Db, profileId: string, id: string): Promise<void> {
  await db.run('DELETE FROM pay_rates WHERE profile_id = ? AND id = ?', [profileId, id]);
}

/* ---------------- Statutory Settings ---------------- */

type StatRow = {
  id: string;
  profileId: string;
  effectiveFrom: DateStr;
  monthlyBasis: number;
  sssEnabled: number;
  philhealthEnabled: number;
  pagibigEnabled: number;
  sssSchedule: DeductionSchedule;
  philhealthSchedule: DeductionSchedule;
  pagibigSchedule: DeductionSchedule;
  createdAt: string;
};

const mapStat = (r: StatRow): StatutorySettingRow => ({
  ...r,
  sssEnabled: bool(r.sssEnabled),
  philhealthEnabled: bool(r.philhealthEnabled),
  pagibigEnabled: bool(r.pagibigEnabled),
  sssSchedule: r.sssSchedule ?? DEFAULT_STATUTORY_SCHEDULES.sss,
  philhealthSchedule: r.philhealthSchedule ?? DEFAULT_STATUTORY_SCHEDULES.philhealth,
  pagibigSchedule: r.pagibigSchedule ?? DEFAULT_STATUTORY_SCHEDULES.pagibig,
});

export async function listStatutorySettings(
  db: Db,
  profileId: string,
): Promise<StatutorySettingRow[]> {
  const rows = await db.all<StatRow>(
    `SELECT id, profile_id AS profileId, effective_from AS effectiveFrom,
     monthly_basis AS monthlyBasis, sss_enabled AS sssEnabled,
     philhealth_enabled AS philhealthEnabled, pagibig_enabled AS pagibigEnabled,
     sss_schedule AS sssSchedule, philhealth_schedule AS philhealthSchedule,
     pagibig_schedule AS pagibigSchedule, created_at AS createdAt
     FROM statutory_settings WHERE profile_id = ? ORDER BY effective_from DESC`,
    [profileId],
  );
  return rows.map(mapStat);
}

export async function upsertStatutorySetting(
  db: Db,
  profileId: string,
  setting: StatutorySetting,
): Promise<string> {
  if (!isValidDate(setting.effectiveFrom)) throw new Error('Invalid effective date.');
  if (setting.monthlyBasis < 0) throw new Error('Monthly basis cannot be negative.');
  const existing = await db.first<{ id: string }>(
    'SELECT id FROM statutory_settings WHERE profile_id = ? AND effective_from = ?',
    [profileId, setting.effectiveFrom],
  );
  const id = existing?.id ?? newId();
  const sssSched = setting.sssSchedule ?? DEFAULT_STATUTORY_SCHEDULES.sss;
  const phSched = setting.philhealthSchedule ?? DEFAULT_STATUTORY_SCHEDULES.philhealth;
  const piSched = setting.pagibigSchedule ?? DEFAULT_STATUTORY_SCHEDULES.pagibig;
  await db.run(
    `INSERT INTO statutory_settings
     (id, profile_id, effective_from, monthly_basis, sss_enabled, philhealth_enabled, pagibig_enabled,
      sss_schedule, philhealth_schedule, pagibig_schedule, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(profile_id, effective_from) DO UPDATE SET
       monthly_basis = excluded.monthly_basis,
       sss_enabled = excluded.sss_enabled,
       philhealth_enabled = excluded.philhealth_enabled,
       pagibig_enabled = excluded.pagibig_enabled,
       sss_schedule = excluded.sss_schedule,
       philhealth_schedule = excluded.philhealth_schedule,
       pagibig_schedule = excluded.pagibig_schedule`,
    [
      id,
      profileId,
      setting.effectiveFrom,
      Math.round(setting.monthlyBasis),
      setting.sssEnabled ? 1 : 0,
      setting.philhealthEnabled ? 1 : 0,
      setting.pagibigEnabled ? 1 : 0,
      sssSched,
      phSched,
      piSched,
      nowIso(),
    ],
  );
  return id;
}

export async function deleteStatutorySetting(
  db: Db,
  profileId: string,
  id: string,
): Promise<void> {
  await db.run('DELETE FROM statutory_settings WHERE profile_id = ? AND id = ?', [profileId, id]);
}

/* ---------------- Statutory Overrides ---------------- */

export async function getStatutoryOverride(
  db: Db,
  profileId: string,
  month: string,
): Promise<StatutoryOverrideRow | null> {
  return db.first<StatutoryOverrideRow>(
    `SELECT profile_id AS profileId, month, sss, philhealth, pagibig, note, updated_at AS updatedAt
     FROM statutory_overrides WHERE profile_id = ? AND month = ?`,
    [profileId, month],
  );
}

export async function saveStatutoryOverride(
  db: Db,
  profileId: string,
  month: string,
  override: StatutoryOverride & { note?: string | null },
): Promise<void> {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new Error('Invalid month key.');
  await db.run(
    `INSERT INTO statutory_overrides (profile_id, month, sss, philhealth, pagibig, note, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(profile_id, month) DO UPDATE SET
       sss = excluded.sss,
       philhealth = excluded.philhealth,
       pagibig = excluded.pagibig,
       note = excluded.note,
       updated_at = excluded.updated_at`,
    [
      profileId,
      month,
      override.sss,
      override.philhealth,
      override.pagibig,
      cleanOpt(override.note),
      nowIso(),
    ],
  );
}

export async function clearStatutoryOverride(
  db: Db,
  profileId: string,
  month: string,
): Promise<void> {
  await db.run('DELETE FROM statutory_overrides WHERE profile_id = ? AND month = ?', [
    profileId,
    month,
  ]);
}

/* ---------------- Payroll Adjustments ---------------- */

export async function listAdjustments(
  db: Db,
  profileId: string,
  periodKey: string,
): Promise<PayrollAdjustmentRow[]> {
  return db.all<PayrollAdjustmentRow>(
    `SELECT id, profile_id AS profileId, period_key AS periodKey, kind, label, amount,
     work_date AS workDate, created_at AS createdAt, updated_at AS updatedAt
     FROM payroll_adjustments WHERE profile_id = ? AND period_key = ? ORDER BY kind, created_at`,
    [profileId, periodKey],
  );
}

export async function createAdjustment(
  db: Db,
  profileId: string,
  input: {
    periodKey: string;
    kind: 'EARNING' | 'DEDUCTION';
    label: string;
    amount: Centavos;
    workDate?: DateStr | null;
  },
): Promise<string> {
  parsePeriodKey(input.periodKey);
  if (!input.label.trim()) throw new Error('Label is required.');
  if (input.amount < 0) throw new Error('Amount cannot be negative.');
  const id = newId();
  const now = nowIso();
  await db.run(
    `INSERT INTO payroll_adjustments
     (id, profile_id, period_key, kind, label, amount, work_date, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      profileId,
      input.periodKey,
      input.kind,
      input.label.trim(),
      Math.round(input.amount),
      input.workDate ?? null,
      now,
      now,
    ],
  );
  return id;
}

export async function deleteAdjustment(
  db: Db,
  profileId: string,
  id: string,
): Promise<void> {
  await db.run('DELETE FROM payroll_adjustments WHERE profile_id = ? AND id = ?', [profileId, id]);
}

/* ---------------- Integrated Salary Calculation ---------------- */

export async function loadPayrollForPeriod(
  db: Db,
  profileId: string,
  period: PayPeriod,
): Promise<PayrollResult> {
  const [shifts, assignments, rates, statutorySettings, override, adjustments] =
    await Promise.all([
      listShifts(db, profileId, period.start, period.end),
      listAssignmentsInRange(db, profileId, period.start, period.end),
      listRates(db, profileId),
      listStatutorySettings(db, profileId),
      getStatutoryOverride(db, profileId, `${period.year}-${String(period.month).padStart(2, '0')}`),
      listAdjustments(db, profileId, period.key),
    ]);

  const byShift = new Map<string, { department: string; name: string }[]>();
  for (const a of assignments) {
    if (!a.shiftId) continue;
    const list = byShift.get(a.shiftId) ?? [];
    list.push({ department: a.department, name: a.stationName });
    byShift.set(a.shiftId, list);
  }

  const days: PayrollDayInput[] = shifts.map((s) => ({
    dutyId: s.id,
    workDate: s.workDate,
    shiftName: s.name,
    startMin: s.startMin,
    endMin: s.endMin,
    otMinutes: s.otMinutes,
    holidayPay: s.holidayPay,
    stations: byShift.get(s.id) ?? [],
  }));

  return computePayroll({
    period,
    days,
    rates,
    statutorySettings,
    statutoryOverride: override,
    adjustments,
  });
}

export async function loadMonthlySummary(
  db: Db,
  profileId: string,
  year: number,
  month: number,
): Promise<MonthlySummaryResult> {
  const [periodA, periodB] = await Promise.all([
    loadPayrollForPeriod(db, profileId, makePeriod(year, month, 'A')),
    loadPayrollForPeriod(db, profileId, makePeriod(year, month, 'B')),
  ]);

  const statutoryLines: MonthlySummaryResult['statutoryLines'] = [];
  for (const key of ['sss', 'philhealth', 'pagibig'] as const) {
    const a = periodA.statutory.find((s) => s.key === key);
    const b = periodB.statutory.find((s) => s.key === key);
    if (!a && !b) continue;
    const firstCutoff = a?.cutoffAmount ?? 0;
    const secondCutoff = b?.cutoffAmount ?? 0;
    statutoryLines.push({
      key,
      label: a?.label ?? b?.label ?? key,
      firstCutoff,
      secondCutoff,
      monthlyTotal: firstCutoff + secondCutoff,
      basis: a?.basis ?? b?.basis ?? '',
      source: a?.source ?? b?.source ?? '',
      overridden: Boolean(a?.overridden || b?.overridden),
    });
  }

  const statutoryTotal = statutoryLines.reduce((acc, s) => acc + s.monthlyTotal, 0);
  const grossPay = periodA.grossPay + periodB.grossPay;
  const totalDeductions = periodA.totalDeductions + periodB.totalDeductions;

  return {
    year,
    month,
    periodA,
    periodB,
    daysWorked: periodA.totals.daysWorked + periodB.totals.daysWorked,
    holidayDays: periodA.totals.holidayDays + periodB.totals.holidayDays,
    workedMinutes: periodA.totals.workedMinutes + periodB.totals.workedMinutes,
    regularMinutes: periodA.totals.regularMinutes + periodB.totals.regularMinutes,
    overtimeMinutes: periodA.totals.overtimeMinutes + periodB.totals.overtimeMinutes,
    nightDiffMinutes: periodA.totals.nightDiffMinutes + periodB.totals.nightDiffMinutes,
    regularPay: periodA.totals.regularPay + periodB.totals.regularPay,
    holidayPremium: periodA.totals.holidayPremium + periodB.totals.holidayPremium,
    overtimePay: periodA.totals.overtimePay + periodB.totals.overtimePay,
    nightDiffPay: periodA.totals.nightDiffPay + periodB.totals.nightDiffPay,
    otherEarningsTotal: periodA.otherEarningsTotal + periodB.otherEarningsTotal,
    otherDeductionsTotal: periodA.otherDeductionsTotal + periodB.otherDeductionsTotal,
    statutoryLines,
    statutoryTotal,
    grossPay,
    totalDeductions,
    netPay: grossPay - totalDeductions,
  };
}

/* ---------------- Payslips ---------------- */

const P_SELECT = `SELECT id, profile_id AS profileId, period_key AS periodKey, version, status,
  gross, deductions, net, actual_received AS actualReceived, snapshot_json AS snapshotJson,
  notes, finalized_at AS finalizedAt FROM payslips`;

export async function listPayslips(db: Db, profileId: string): Promise<PayslipRecord[]> {
  return db.all<PayslipRecord>(
    `${P_SELECT} WHERE profile_id = ? ORDER BY period_key DESC, version DESC`,
    [profileId],
  );
}

export async function getPayslip(
  db: Db,
  profileId: string,
  id: string,
): Promise<PayslipRecord | null> {
  return db.first<PayslipRecord>(`${P_SELECT} WHERE profile_id = ? AND id = ?`, [profileId, id]);
}

export function parsePayslipSnapshot(record: PayslipRecord): PayslipSnapshotData {
  return JSON.parse(record.snapshotJson) as PayslipSnapshotData;
}

export async function finalizePayslip(
  db: Db,
  profileId: string,
  periodKey: string,
  payroll: PayrollResult,
  profile: Profile,
  notes?: string | null,
): Promise<PayslipRecord> {
  const id = newId();
  const finalizedAt = nowIso();
  const snapshot: PayslipSnapshotData = {
    profile: {
      id: profile.id,
      name: profile.name,
      employeeNo: profile.employeeNo,
      company: profile.company,
      branch: profile.branch,
      position: profile.position,
    },
    payroll,
    finalizedAt,
  };

  await db.transaction(async () => {
    const maxRow = await db.first<{ v: number | null }>(
      'SELECT MAX(version) AS v FROM payslips WHERE profile_id = ? AND period_key = ?',
      [profileId, periodKey],
    );
    const nextVersion = (maxRow?.v ?? 0) + 1;
    await db.run(
      `UPDATE payslips SET status = 'SUPERSEDED' WHERE profile_id = ? AND period_key = ? AND status = 'FINAL'`,
      [profileId, periodKey],
    );
    await db.run(
      `INSERT INTO payslips
       (id, profile_id, period_key, version, status, gross, deductions, net, actual_received, snapshot_json, notes, finalized_at)
       VALUES (?, ?, ?, ?, 'FINAL', ?, ?, ?, NULL, ?, ?, ?)`,
      [
        id,
        profileId,
        periodKey,
        nextVersion,
        payroll.grossPay,
        payroll.totalDeductions,
        payroll.netPay,
        JSON.stringify(snapshot),
        cleanOpt(notes),
        finalizedAt,
      ],
    );
  });

  return (await getPayslip(db, profileId, id))!;
}

export async function updatePayslipReconciliation(
  db: Db,
  profileId: string,
  id: string,
  actualReceived: Centavos | null,
  notes?: string | null,
): Promise<void> {
  await db.run(
    'UPDATE payslips SET actual_received = ?, notes = ? WHERE profile_id = ? AND id = ?',
    [actualReceived, cleanOpt(notes), profileId, id],
  );
}

export async function deletePayslip(db: Db, profileId: string, id: string): Promise<void> {
  await db.run('DELETE FROM payslips WHERE profile_id = ? AND id = ?', [profileId, id]);
}
