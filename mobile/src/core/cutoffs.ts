import { addDays, daysInMonth, makeDate, type DateStr } from './time';

/**
 * Payroll cutoffs (confirmed):
 *  - Period A: 1st–15th, expected payday the 19th of the same month.
 *  - Period B: 16th–month-end, expected payday the 4th of the following month.
 * Period key format: "YYYY-MM-A" | "YYYY-MM-B".
 */
export type PeriodHalf = 'A' | 'B';

export interface PayPeriod {
  key: string;
  year: number;
  month: number; // 1-12
  half: PeriodHalf;
  start: DateStr;
  end: DateStr;
  payday: DateStr;
  label: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function makePeriod(year: number, month: number, half: PeriodHalf): PayPeriod {
  const last = daysInMonth(year, month);
  const start = makeDate(year, month, half === 'A' ? 1 : 16);
  const end = makeDate(year, month, half === 'A' ? 15 : last);
  const payday =
    half === 'A'
      ? makeDate(year, month, 19)
      : month === 12
        ? makeDate(year + 1, 1, 4)
        : makeDate(year, month + 1, 4);
  const label = `${MONTHS[month - 1]} ${half === 'A' ? 1 : 16}–${half === 'A' ? 15 : last}, ${year}`;
  return {
    key: `${year}-${String(month).padStart(2, '0')}-${half}`,
    year,
    month,
    half,
    start,
    end,
    payday,
    label,
  };
}

export function periodForDate(date: DateStr): PayPeriod {
  const [y, m, d] = date.split('-').map(Number);
  return makePeriod(y, m, d <= 15 ? 'A' : 'B');
}

export function parsePeriodKey(key: string): PayPeriod {
  const m = /^(\d{4})-(\d{2})-(A|B)$/.exec(key);
  if (!m) throw new Error(`Invalid period key "${key}"`);
  return makePeriod(Number(m[1]), Number(m[2]), m[3] as PeriodHalf);
}

export function previousPeriod(p: PayPeriod): PayPeriod {
  if (p.half === 'B') return makePeriod(p.year, p.month, 'A');
  return p.month === 1 ? makePeriod(p.year - 1, 12, 'B') : makePeriod(p.year, p.month - 1, 'B');
}

export function nextPeriod(p: PayPeriod): PayPeriod {
  if (p.half === 'A') return makePeriod(p.year, p.month, 'B');
  return p.month === 12 ? makePeriod(p.year + 1, 1, 'A') : makePeriod(p.year, p.month + 1, 'A');
}

/** All paydays (date -> period) that fall within [from, to]. */
export function paydaysBetween(from: DateStr, to: DateStr): { date: DateStr; period: PayPeriod }[] {
  const out: { date: DateStr; period: PayPeriod }[] = [];
  // Start two periods earlier so a B-period payday (next month) is captured.
  let p = previousPeriod(previousPeriod(periodForDate(from)));
  for (let i = 0; i < 200; i++) {
    if (p.payday > to) break;
    if (p.payday >= from) out.push({ date: p.payday, period: p });
    p = nextPeriod(p);
  }
  return out;
}

export function datesInPeriod(p: PayPeriod): DateStr[] {
  const out: DateStr[] = [];
  for (let d = p.start; d <= p.end; d = addDays(d, 1)) out.push(d);
  return out;
}
