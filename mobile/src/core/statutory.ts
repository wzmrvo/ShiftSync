import { roundCentavos, type Centavos } from './money';
import type { DateStr } from './time';

/**
 * Philippine statutory EMPLOYEE contributions, data-driven by effective date.
 *
 * Sources (collected 2026-12-18 from published summaries of the official circulars;
 * re-verify against SSS, PhilHealth and Pag-IBIG publications before relying on them):
 *  - SSS: Circular 2024-006 (eff. 2025-01-01): 15% total, employee 5%, MSC ₱5,000–₱35,000
 *    in ₱500 steps. Previous schedule Circular 2022-033 (eff. 2023-01-01): employee 4.5%,
 *    MSC ₱4,000–₱30,000.
 *  - PhilHealth: RA 11223 (eff. 2024-01-01): 5% premium, floor ₱10,000, ceiling ₱100,000,
 *    shared equally (employee 2.5%).
 *  - Pag-IBIG: HDMF Circular 460 (eff. 2024-02-01): employee 1% if compensation ≤ ₱1,500,
 *    else 2%; max fund salary ₱10,000 (₱200 max). Before: MFS ₱5,000.
 *
 * Contribution basis (confirmed): a user-entered monthly salary basis with effective date.
 * Rounding (assumption): employee share rounded half-up to the centavo.
 */

export interface SssSchedule {
  effectiveFrom: DateStr;
  employeeRate: number;
  minMsc: number;
  maxMsc: number;
  step: number;
  source: string;
}

export interface PhilHealthSchedule {
  effectiveFrom: DateStr;
  premiumRate: number;
  employeeShare: number;
  floor: number;
  ceiling: number;
  source: string;
}

export interface PagIbigSchedule {
  effectiveFrom: DateStr;
  lowRate: number;
  lowThreshold: number;
  highRate: number;
  maxFundSalary: number;
  source: string;
}

export const SSS_SCHEDULES: SssSchedule[] = [
  {
    effectiveFrom: '2023-01-01',
    employeeRate: 0.045,
    minMsc: 4000,
    maxMsc: 30000,
    step: 500,
    source: 'SSS Circular 2022-033',
  },
  {
    effectiveFrom: '2025-01-01',
    employeeRate: 0.05,
    minMsc: 5000,
    maxMsc: 35000,
    step: 500,
    source: 'SSS Circular 2024-006',
  },
];

export const PHILHEALTH_SCHEDULES: PhilHealthSchedule[] = [
  {
    effectiveFrom: '2024-01-01',
    premiumRate: 0.05,
    employeeShare: 0.5,
    floor: 10000,
    ceiling: 100000,
    source: 'RA 11223 / PhilHealth Circular 2020-0005',
  },
];

export const PAGIBIG_SCHEDULES: PagIbigSchedule[] = [
  {
    effectiveFrom: '2019-01-01',
    lowRate: 0.01,
    lowThreshold: 1500,
    highRate: 0.02,
    maxFundSalary: 5000,
    source: 'HDMF Circular 274',
  },
  {
    effectiveFrom: '2024-02-01',
    lowRate: 0.01,
    lowThreshold: 1500,
    highRate: 0.02,
    maxFundSalary: 10000,
    source: 'HDMF Circular 460',
  },
];

function pick<T extends { effectiveFrom: DateStr }>(list: T[], date: DateStr): T | null {
  let found: T | null = null;
  for (const s of list) if (s.effectiveFrom <= date && (!found || s.effectiveFrom > found.effectiveFrom)) found = s;
  return found;
}

/** Monthly Salary Credit: compensation rounded to the nearest step (half-up), clamped. */
export function sssMsc(compensation: number, s: SssSchedule): number {
  const msc = Math.floor(compensation / s.step + 0.5) * s.step;
  return Math.min(s.maxMsc, Math.max(s.minMsc, msc));
}

export interface StatutoryLine {
  amount: Centavos;
  basis: string;
  source: string;
}

export interface StatutoryResult {
  sss: StatutoryLine | null;
  philhealth: StatutoryLine | null;
  pagibig: StatutoryLine | null;
  warnings: string[];
}

export interface StatutoryToggles {
  sss: boolean;
  philhealth: boolean;
  pagibig: boolean;
}

/**
 * Monthly employee contributions for `month` (any date within the month; the schedule in effect
 * on the 1st of the month is used) on a monthly compensation basis in pesos.
 */
export function computeMonthlyStatutory(
  monthFirstDay: DateStr,
  monthlyBasisPesos: number,
  toggles: StatutoryToggles = { sss: true, philhealth: true, pagibig: true },
): StatutoryResult {
  const warnings: string[] = [];
  const basis = Math.max(0, monthlyBasisPesos);
  const result: StatutoryResult = { sss: null, philhealth: null, pagibig: null, warnings };

  if (basis <= 0) {
    warnings.push('No monthly contribution basis set; statutory deductions are not calculated.');
    return result;
  }

  if (toggles.sss) {
    const s = pick(SSS_SCHEDULES, monthFirstDay);
    if (!s) warnings.push(`No SSS schedule available for ${monthFirstDay}.`);
    else {
      const msc = sssMsc(basis, s);
      result.sss = {
        amount: roundCentavos(msc * s.employeeRate * 100),
        basis: `MSC ₱${msc.toLocaleString('en-US')} × ${(s.employeeRate * 100).toFixed(1)}%`,
        source: s.source,
      };
    }
  }

  if (toggles.philhealth) {
    const p = pick(PHILHEALTH_SCHEDULES, monthFirstDay);
    if (!p) warnings.push(`No PhilHealth schedule available for ${monthFirstDay}.`);
    else {
      const b = Math.min(p.ceiling, Math.max(p.floor, basis));
      result.philhealth = {
        amount: roundCentavos(b * p.premiumRate * p.employeeShare * 100),
        basis: `₱${b.toLocaleString('en-US')} × ${(p.premiumRate * 100).toFixed(1)}% ÷ 2`,
        source: p.source,
      };
    }
  }

  if (toggles.pagibig) {
    const g = pick(PAGIBIG_SCHEDULES, monthFirstDay);
    if (!g) warnings.push(`No Pag-IBIG schedule available for ${monthFirstDay}.`);
    else {
      const rate = basis <= g.lowThreshold ? g.lowRate : g.highRate;
      const fs = Math.min(basis, g.maxFundSalary);
      result.pagibig = {
        amount: roundCentavos(fs * rate * 100),
        basis: `₱${fs.toLocaleString('en-US')} × ${(rate * 100).toFixed(0)}%`,
        source: g.source,
      };
    }
  }

  return result;
}
