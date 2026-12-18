import { makePeriod, type PayPeriod, type PeriodHalf } from './cutoffs';
import { computeDuty, type DutyMetrics, type HolidayPayType } from './duty';
import { earningsFor, roundCentavos, splitMonthly, type Centavos } from './money';
import { computeMonthlyStatutory, type StatutoryResult } from './statutory';
import { daysInMonth, makeDate, type DateStr } from './time';

/**
 * Personal salary ESTIMATE engine. Pure and deterministic:
 *
 *  regular pay     = regular minutes / 60 × regular hourly rate
 *  holiday premium = DOUBLE_200 -> 100% of regularPay (total 2× regular)
 *                    SPECIAL_30 ->  30% of regularPay (total 1.3× regular)
 *                    NONE       ->   0
 *  OT pay          = OT minutes / 60 × configured OT hourly rate (no holiday multiplier)
 *  ND premium      = ND minutes / 60 × ND premium per hour (adds on top across 22:00–06:00)
 *  gross           = Σ day pay + other earnings
 *  deductions      = SSS + PhilHealth + Pag-IBIG (monthly share for this cutoff) + other deductions
 *  net             = gross − deductions
 */

export interface PayRate {
  effectiveFrom: DateStr;
  regularRate: Centavos;
  overtimeRate: Centavos;
  nightDiffRate: Centavos;
}

export type DeductionSchedule = 'FIRST' | 'SECOND' | 'SPLIT';

export const DEFAULT_STATUTORY_SCHEDULES: Record<'sss' | 'philhealth' | 'pagibig', DeductionSchedule> = {
  sss: 'FIRST',
  philhealth: 'SECOND',
  pagibig: 'SECOND',
};

export function scheduleLabel(schedule: DeductionSchedule): string {
  switch (schedule) {
    case 'FIRST':
      return '1st–15th';
    case 'SECOND':
      return '16th–End';
    default:
      return '50/50 split';
  }
}

export function allocateStatutory(
  monthlyAmount: Centavos,
  schedule: DeductionSchedule,
  half: PeriodHalf,
): Centavos {
  if (schedule === 'FIRST') return half === 'A' ? monthlyAmount : 0;
  if (schedule === 'SECOND') return half === 'B' ? monthlyAmount : 0;
  const split = splitMonthly(monthlyAmount);
  return half === 'A' ? split.first : split.second;
}

export interface StatutorySetting {
  effectiveFrom: DateStr;
  monthlyBasis: Centavos;
  sssEnabled: boolean;
  philhealthEnabled: boolean;
  pagibigEnabled: boolean;
  sssSchedule?: DeductionSchedule;
  philhealthSchedule?: DeductionSchedule;
  pagibigSchedule?: DeductionSchedule;
}

export interface StatutoryOverride {
  sss: Centavos | null;
  philhealth: Centavos | null;
  pagibig: Centavos | null;
}

export interface PayrollDayInput {
  dutyId: string;
  workDate: DateStr;
  shiftName: string;
  startMin: number;
  endMin: number;
  otMinutes: number;
  holidayPay: HolidayPayType;
  stations: { department: string; name: string }[];
}

export interface PayrollAdjustment {
  id: string;
  kind: 'EARNING' | 'DEDUCTION';
  label: string;
  amount: Centavos;
  workDate: DateStr | null;
}

export interface PayrollInput {
  period: PayPeriod;
  days: PayrollDayInput[];
  rates: PayRate[];
  statutorySettings: StatutorySetting[];
  statutoryOverride: StatutoryOverride | null;
  adjustments: PayrollAdjustment[];
}

export interface PayrollDayResult extends DutyMetrics {
  dutyId: string;
  workDate: DateStr;
  shiftName: string;
  startMin: number;
  endMin: number;
  stations: { department: string; name: string }[];
  rate: PayRate;
  regularPay: Centavos;
  holidayPremium: Centavos;
  overtimePay: Centavos;
  nightDiffPay: Centavos;
  totalPay: Centavos;
}

export interface StatutoryCutoffLine {
  key: 'sss' | 'philhealth' | 'pagibig';
  label: string;
  schedule: DeductionSchedule;
  monthlyComputed: Centavos | null;
  monthlyApplied: Centavos;
  overridden: boolean;
  cutoffAmount: Centavos;
  basis: string;
  source: string;
}

export interface PayrollResult {
  period: PayPeriod;
  days: PayrollDayResult[];
  totals: {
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
  };
  otherEarnings: PayrollAdjustment[];
  otherDeductions: PayrollAdjustment[];
  otherEarningsTotal: Centavos;
  otherDeductionsTotal: Centavos;
  statutory: StatutoryCutoffLine[];
  statutoryTotal: Centavos;
  statutoryBasis: Centavos | null;
  grossPay: Centavos;
  totalDeductions: Centavos;
  netPay: Centavos;
  warnings: string[];
}

export function rateForDate(rates: PayRate[], date: DateStr): PayRate | null {
  let found: PayRate | null = null;
  for (const r of rates) {
    if (r.effectiveFrom <= date && (!found || r.effectiveFrom > found.effectiveFrom)) {
      found = r;
    }
  }
  return found;
}

export function statutorySettingForMonth(
  settings: StatutorySetting[],
  year: number,
  month: number,
): StatutorySetting | null {
  const first = makeDate(year, month, 1);
  const last = makeDate(year, month, daysInMonth(year, month));
  let best: StatutorySetting | null = null;
  for (const s of settings) {
    if (s.effectiveFrom <= first && (!best || s.effectiveFrom > best.effectiveFrom)) best = s;
  }
  if (best) return best;
  for (const s of settings) {
    if (s.effectiveFrom <= last && (!best || s.effectiveFrom > best.effectiveFrom)) best = s;
  }
  return best;
}

const ZERO_RATE: PayRate = {
  effectiveFrom: '0000-01-01',
  regularRate: 0,
  overtimeRate: 0,
  nightDiffRate: 0,
};

export function computeHolidayPremium(
  regularPay: Centavos,
  holidayPay: HolidayPayType,
): Centavos {
  if (holidayPay === 'DOUBLE_200') return regularPay;
  if (holidayPay === 'SPECIAL_30') return roundCentavos(regularPay * 0.3);
  return 0;
}

export function computePayroll(input: PayrollInput): PayrollResult {
  const { period } = input;
  const warnings: string[] = [];
  const days: PayrollDayResult[] = [];
  let warnedMissingRate = false;

  const sorted = [...input.days].sort((a, b) =>
    a.workDate !== b.workDate ? (a.workDate < b.workDate ? -1 : 1) : a.startMin - b.startMin,
  );

  for (const d of sorted) {
    if (d.workDate < period.start || d.workDate > period.end) continue;
    let metrics: DutyMetrics;
    try {
      metrics = computeDuty({
        workDate: d.workDate,
        startMin: d.startMin,
        endMin: d.endMin,
        otMinutes: d.otMinutes,
        holidayPay: d.holidayPay,
      });
    } catch (e) {
      warnings.push(`Duty on ${d.workDate} is invalid: ${(e as Error).message}`);
      continue;
    }

    let rate = rateForDate(input.rates, d.workDate);
    if (!rate) {
      if (!warnedMissingRate) {
        warnings.push('Add your hourly pay rate in Settings to see salary estimates.');
        warnedMissingRate = true;
      }
      rate = ZERO_RATE;
    }

    const regularPay = earningsFor(metrics.regularMinutes, rate.regularRate);
    const holidayPremium = computeHolidayPremium(regularPay, metrics.holidayPay);
    const overtimePay = earningsFor(metrics.overtimeMinutes, rate.overtimeRate);
    const nightDiffPay = earningsFor(metrics.nightDiffMinutes, rate.nightDiffRate);

    days.push({
      ...metrics,
      dutyId: d.dutyId,
      workDate: d.workDate,
      shiftName: d.shiftName,
      startMin: d.startMin,
      endMin: d.endMin,
      stations: d.stations,
      rate,
      regularPay,
      holidayPremium,
      overtimePay,
      nightDiffPay,
      totalPay: regularPay + holidayPremium + overtimePay + nightDiffPay,
    });
  }

  const sum = (f: (x: PayrollDayResult) => number) => days.reduce((a, x) => a + f(x), 0);
  const totals = {
    daysWorked: new Set(days.map((d) => d.workDate)).size,
    holidayDays: days.filter((d) => d.holidayPay !== 'NONE').length,
    workedMinutes: sum((d) => d.workedMinutes),
    regularMinutes: sum((d) => d.regularMinutes),
    overtimeMinutes: sum((d) => d.overtimeMinutes),
    nightDiffMinutes: sum((d) => d.nightDiffMinutes),
    regularPay: sum((d) => d.regularPay),
    holidayPremium: sum((d) => d.holidayPremium),
    overtimePay: sum((d) => d.overtimePay),
    nightDiffPay: sum((d) => d.nightDiffPay),
  };

  const inPeriod = (a: PayrollAdjustment) =>
    !a.workDate || (a.workDate >= period.start && a.workDate <= period.end);
  const otherEarnings = input.adjustments.filter((a) => a.kind === 'EARNING' && inPeriod(a));
  const otherDeductions = input.adjustments.filter((a) => a.kind === 'DEDUCTION' && inPeriod(a));
  const otherEarningsTotal = otherEarnings.reduce((a, x) => a + x.amount, 0);
  const otherDeductionsTotal = otherDeductions.reduce((a, x) => a + x.amount, 0);

  const setting = statutorySettingForMonth(input.statutorySettings, period.year, period.month);
  const statutory: StatutoryCutoffLine[] = [];
  let computed: StatutoryResult | null = null;
  if (!setting) {
    warnings.push('Add your monthly salary basis in Settings to include SSS, PhilHealth & Pag-IBIG.');
  } else {
    computed = computeMonthlyStatutory(
      makeDate(period.year, period.month, 1),
      setting.monthlyBasis / 100,
      {
        sss: setting.sssEnabled,
        philhealth: setting.philhealthEnabled,
        pagibig: setting.pagibigEnabled,
      },
    );
    warnings.push(...computed.warnings);
  }

  const labels = { sss: 'SSS', philhealth: 'PhilHealth', pagibig: 'Pag-IBIG' } as const;
  const schedules: Record<'sss' | 'philhealth' | 'pagibig', DeductionSchedule> = {
    sss: setting?.sssSchedule ?? DEFAULT_STATUTORY_SCHEDULES.sss,
    philhealth: setting?.philhealthSchedule ?? DEFAULT_STATUTORY_SCHEDULES.philhealth,
    pagibig: setting?.pagibigSchedule ?? DEFAULT_STATUTORY_SCHEDULES.pagibig,
  };
  for (const key of ['sss', 'philhealth', 'pagibig'] as const) {
    const line = computed?.[key] ?? null;
    const override = input.statutoryOverride?.[key] ?? null;
    if (!line && override === null) continue;
    const monthlyApplied = override ?? line?.amount ?? 0;
    const schedule = schedules[key];
    statutory.push({
      key,
      label: labels[key],
      schedule,
      monthlyComputed: line?.amount ?? null,
      monthlyApplied,
      overridden: override !== null,
      cutoffAmount: allocateStatutory(monthlyApplied, schedule, period.half),
      basis: override !== null ? 'Adjusted manually' : (line?.basis ?? ''),
      source: line?.source ?? 'Manual',
    });
  }
  const statutoryTotal = statutory.reduce((a, x) => a + x.cutoffAmount, 0);

  const grossPay =
    totals.regularPay +
    totals.holidayPremium +
    totals.overtimePay +
    totals.nightDiffPay +
    otherEarningsTotal;
  const totalDeductions = statutoryTotal + otherDeductionsTotal;

  return {
    period,
    days,
    totals,
    otherEarnings,
    otherDeductions,
    otherEarningsTotal,
    otherDeductionsTotal,
    statutory,
    statutoryTotal,
    statutoryBasis: setting?.monthlyBasis ?? null,
    grossPay,
    totalDeductions,
    netPay: grossPay - totalDeductions,
    warnings,
  };
}

export function monthPeriods(year: number, month: number): [PayPeriod, PayPeriod] {
  return [makePeriod(year, month, 'A'), makePeriod(year, month, 'B')];
}
