import { describe, expect, it } from 'vitest';

import { makePeriod, paydaysBetween, periodForDate } from '../cutoffs';
import { computeDuty, defaultHolidayPayFor, nightMinutesAbs } from '../duty';
import { earningsFor, formatPeso, parsePesoInput, splitMonthly, toCentavos } from '../money';
import { computePayroll, type PayRate, type PayrollDayInput, type StatutorySetting } from '../payroll';
import { computeMonthlyStatutory, sssMsc, SSS_SCHEDULES } from '../statutory';
import { scheduledInterval, shiftDurationMinutes, toAbsMinutes } from '../time';

const RATE: PayRate = {
  effectiveFrom: '2026-01-01',
  regularRate: toCentavos(80),
  overtimeRate: toCentavos(100),
  nightDiffRate: toCentavos(8),
};

function duty(
  p: Partial<PayrollDayInput> & { workDate: string; startMin: number; endMin: number },
): PayrollDayInput {
  return {
    dutyId: p.workDate + p.startMin,
    shiftName: 'Opening',
    otMinutes: 0,
    holidayPay: 'NONE',
    stations: [],
    ...p,
  };
}

describe('time & shifts', () => {
  it('handles overnight durations', () => {
    expect(shiftDurationMinutes(22 * 60, 4 * 60)).toBe(360);
    expect(shiftDurationMinutes(6 * 60, 12 * 60)).toBe(360);
    expect(scheduledInterval('2026-12-31', 22 * 60, 4 * 60)).toEqual({
      start: '2026-12-31T22:00',
      end: '2027-01-01T04:00',
    });
  });
});

describe('duty metrics & night differential', () => {
  it('opening (06:00–12:00) and mid (12:00–18:00) yield 6 paid hours with 0h ND', () => {
    const opening = computeDuty({
      workDate: '2026-12-01',
      startMin: 6 * 60,
      endMin: 12 * 60,
      otMinutes: 0,
      holidayPay: 'NONE',
    });
    expect(opening.regularMinutes).toBe(360);
    expect(opening.nightDiffMinutes).toBe(0);
    expect(opening.isOvernight).toBe(false);

    const mid = computeDuty({
      workDate: '2026-12-01',
      startMin: 12 * 60,
      endMin: 18 * 60,
      otMinutes: 0,
      holidayPay: 'NONE',
    });
    expect(mid.regularMinutes).toBe(360);
    expect(mid.nightDiffMinutes).toBe(0);
    expect(mid.isOvernight).toBe(false);
  });

  it('closing (18:00–00:00) earns 2h ND (22:00–00:00) and graveyard (00:00–06:00) earns 6h ND', () => {
    const closing = computeDuty({
      workDate: '2026-12-01',
      startMin: 18 * 60,
      endMin: 0,
      otMinutes: 0,
      holidayPay: 'SPECIAL_30',
    });
    expect(closing.isOvernight).toBe(true);
    expect(closing.regularMinutes).toBe(360);
    expect(closing.nightDiffMinutes).toBe(120);

    const graveyard = computeDuty({
      workDate: '2026-12-02',
      startMin: 0,
      endMin: 6 * 60,
      otMinutes: 120, // 06:00–08:00 OT is outside 22:00–06:00
      holidayPay: 'DOUBLE_200',
    });
    expect(graveyard.isOvernight).toBe(false);
    expect(graveyard.regularMinutes).toBe(360);
    expect(graveyard.overtimeMinutes).toBe(120);
    expect(graveyard.nightDiffMinutes).toBe(360); // strictly 00:00–06:00
  });

  it('overnight shift crossing ND boundary counts 22:00–06:00 once', () => {
    const m = computeDuty({
      workDate: '2026-12-31',
      startMin: 22 * 60,
      endMin: 4 * 60,
      otMinutes: 180,
      holidayPay: 'DOUBLE_200',
    });
    expect(m.isOvernight).toBe(true);
    expect(m.regularMinutes).toBe(360);
    expect(m.overtimeMinutes).toBe(180);
    expect(m.workedMinutes).toBe(540);
    expect(m.nightDiffMinutes).toBe(480); // 22:00–06:00 = 8h, 06:00–07:00 excluded
  });

  it('maps Philippine holiday types to default holiday pay selection', () => {
    expect(defaultHolidayPayFor('REGULAR')).toBe('DOUBLE_200');
    expect(defaultHolidayPayFor('SPECIAL_NON_WORKING')).toBe('SPECIAL_30');
    expect(defaultHolidayPayFor('SPECIAL_WORKING')).toBe('NONE');
    expect(defaultHolidayPayFor(null)).toBe('NONE');
  });

  it('rejects invalid duty inputs', () => {
    expect(() =>
      computeDuty({ workDate: '2026-12-01', startMin: 360, endMin: 360, otMinutes: 0, holidayPay: 'NONE' }),
    ).toThrow();
    expect(() =>
      computeDuty({ workDate: '2026-12-01', startMin: 360, endMin: 720, otMinutes: -10, holidayPay: 'NONE' }),
    ).toThrow();
  });

  it('night minutes across two windows', () => {
    expect(nightMinutesAbs(toAbsMinutes('2026-12-01T04:00'), toAbsMinutes('2026-12-01T23:00'))).toBe(
      120 + 60,
    );
  });
});

describe('money', () => {
  it('splits with the 2nd cutoff taking the remainder', () => {
    expect(splitMonthly(56251)).toEqual({ first: 28125, second: 28126 });
    expect(splitMonthly(100000)).toEqual({ first: 50000, second: 50000 });
  });
  it('earnings rounding half-up', () => {
    expect(earningsFor(378, toCentavos(80))).toBe(50400);
    expect(earningsFor(1, toCentavos(80.5))).toBe(134);
    expect(earningsFor(1, 90)).toBe(2);
  });
  it('formats and parses', () => {
    expect(formatPeso(123456789)).toBe('₱1,234,567.89');
    expect(formatPeso(-5)).toBe('-₱0.05');
    expect(parsePesoInput('1,234.5')).toBe(123450);
    expect(parsePesoInput('abc')).toBeNull();
    expect(parsePesoInput('1.234')).toBeNull();
  });
});

describe('cutoffs', () => {
  it('period A/B boundaries and paydays', () => {
    const a = makePeriod(2026, 2, 'A');
    expect([a.start, a.end, a.payday]).toEqual(['2026-02-01', '2026-02-15', '2026-02-19']);
    const b = makePeriod(2026, 2, 'B');
    expect([b.start, b.end, b.payday]).toEqual(['2026-02-16', '2026-02-28', '2026-03-04']);
    const dec = makePeriod(2026, 12, 'B');
    expect([dec.end, dec.payday]).toEqual(['2026-12-31', '2027-01-04']);
    expect(makePeriod(2028, 2, 'B').end).toBe('2028-02-29');
    expect(periodForDate('2026-12-15').key).toBe('2026-12-A');
    expect(periodForDate('2026-12-16').key).toBe('2026-12-B');
  });
  it('lists paydays in a month', () => {
    expect(paydaysBetween('2027-01-01', '2027-01-31').map((p) => [p.date, p.period.key])).toEqual([
      ['2027-01-04', '2026-12-B'],
      ['2027-01-19', '2027-01-A'],
    ]);
  });
});

describe('statutory', () => {
  const s2025 = SSS_SCHEDULES[1];
  it('SSS MSC brackets (2025 schedule)', () => {
    expect(sssMsc(3000, s2025)).toBe(5000);
    expect(sssMsc(5249.99, s2025)).toBe(5000);
    expect(sssMsc(5250, s2025)).toBe(5500);
    expect(sssMsc(14750, s2025)).toBe(15000);
    expect(sssMsc(34750, s2025)).toBe(35000);
  });
  it('monthly employee shares', () => {
    const r = computeMonthlyStatutory('2026-12-01', 15000);
    expect(r.sss?.amount).toBe(75000);
    expect(r.philhealth?.amount).toBe(37500);
    expect(r.pagibig?.amount).toBe(20000);
  });
  it('uses historical schedule by month', () => {
    const r = computeMonthlyStatutory('2024-06-01', 15000);
    expect(r.sss?.amount).toBe(67500);
  });
});

describe('salary engine with holiday pay', () => {
  const settings: StatutorySetting[] = [
    { effectiveFrom: '2026-01-01', monthlyBasis: toCentavos(15001), sssEnabled: true, philhealthEnabled: true, pagibigEnabled: true },
  ];

  it('computes +30% and Double Pay on regular hours while OT stays at configured OT rate and ND adds on top', () => {
    const period = makePeriod(2026, 12, 'B');
    const r = computePayroll({
      period,
      rates: [RATE],
      statutorySettings: settings,
      statutoryOverride: null,
      adjustments: [],
      days: [
        // Dec 24 (Special +30%): 6h @ 80 = 480 + 30% (144) + 1h OT (100)
        duty({ workDate: '2026-12-24', startMin: 360, endMin: 720, otMinutes: 60, holidayPay: 'SPECIAL_30' }),
        // Dec 25 (Double Pay 2×): 6h graveyard 22:00-04:00 @ 80 = 480 + 100% (480) + 6h ND (48)
        duty({ workDate: '2026-12-25', startMin: 1320, endMin: 240, otMinutes: 0, holidayPay: 'DOUBLE_200' }),
        // Dec 01 (different cutoff -> excluded)
        duty({ workDate: '2026-12-01', startMin: 360, endMin: 720 }),
      ],
    });

    expect(r.days).toHaveLength(2);
    expect(r.totals.holidayDays).toBe(2);
    expect(r.days[0].regularPay).toBe(toCentavos(480));
    expect(r.days[0].holidayPremium).toBe(toCentavos(144));
    expect(r.days[0].overtimePay).toBe(toCentavos(100)); // OT rate, NOT multiplied
    expect(r.days[1].regularPay).toBe(toCentavos(480));
    expect(r.days[1].holidayPremium).toBe(toCentavos(480));
    expect(r.days[1].nightDiffPay).toBe(toCentavos(48));

    expect(r.totals.holidayPremium).toBe(toCentavos(624));
    expect(r.grossPay).toBe(toCentavos(480 + 480 + 624 + 100 + 48));
  });

  it('default schedule puts SSS on 1st–15th and PhilHealth + Pag-IBIG on 16th–End', () => {
    const base = { rates: [RATE], statutorySettings: settings, statutoryOverride: null, adjustments: [], days: [] };
    const a = computePayroll({ ...base, period: makePeriod(2026, 12, 'A') });
    const b = computePayroll({ ...base, period: makePeriod(2026, 12, 'B') });
    expect(a.statutory.find((s) => s.key === 'sss')!.cutoffAmount).toBe(toCentavos(750));
    expect(a.statutory.find((s) => s.key === 'philhealth')!.cutoffAmount).toBe(0);
    expect(a.statutory.find((s) => s.key === 'pagibig')!.cutoffAmount).toBe(0);
    expect(b.statutory.find((s) => s.key === 'sss')!.cutoffAmount).toBe(0);
    expect(b.statutory.find((s) => s.key === 'philhealth')!.cutoffAmount).toBe(toCentavos(375.03));
    expect(b.statutory.find((s) => s.key === 'pagibig')!.cutoffAmount).toBe(toCentavos(200));
  });

  it('SPLIT schedule gives 2nd cutoff the centavo remainder and reconciles monthly totals', () => {
    const splitSettings: StatutorySetting[] = [
      {
        effectiveFrom: '2026-01-01',
        monthlyBasis: toCentavos(15001),
        sssEnabled: true,
        philhealthEnabled: true,
        pagibigEnabled: true,
        sssSchedule: 'SPLIT',
        philhealthSchedule: 'SPLIT',
        pagibigSchedule: 'SPLIT',
      },
    ];
    const base = { rates: [RATE], statutorySettings: splitSettings, statutoryOverride: null, adjustments: [], days: [] };
    const a = computePayroll({ ...base, period: makePeriod(2026, 12, 'A') });
    const b = computePayroll({ ...base, period: makePeriod(2026, 12, 'B') });
    for (const key of ['sss', 'philhealth', 'pagibig'] as const) {
      const la = a.statutory.find((s) => s.key === key)!;
      const lb = b.statutory.find((s) => s.key === key)!;
      expect(la.cutoffAmount + lb.cutoffAmount).toBe(la.monthlyApplied);
      expect(lb.cutoffAmount).toBeGreaterThanOrEqual(la.cutoffAmount);
    }
  });

  it('uses historical pay rate effective on each work date', () => {
    const rates: PayRate[] = [
      RATE,
      { effectiveFrom: '2026-12-10', regularRate: toCentavos(90), overtimeRate: toCentavos(110), nightDiffRate: toCentavos(9) },
    ];
    const r = computePayroll({
      period: makePeriod(2026, 12, 'A'),
      rates,
      statutorySettings: [],
      statutoryOverride: null,
      adjustments: [],
      days: [
        duty({ workDate: '2026-12-09', startMin: 360, endMin: 720 }),
        duty({ workDate: '2026-12-10', startMin: 360, endMin: 720 }),
      ],
    });
    expect(r.days.map((d) => d.regularPay)).toEqual([toCentavos(480), toCentavos(540)]);
  });
});
