import {
  combine,
  dateOf,
  fromAbsMinutes,
  isOvernight,
  isValidDate,
  shiftDurationMinutes,
  toAbsMinutes,
  type DateStr,
} from './time';

/**
 * Simplified Duty Day metrics (2026-12-18):
 *  - Paid breaks: shift duration is never reduced by breaks.
 *  - No clock-in/out, late, or undertime tracking.
 *  - Regular hours = shift duration (startMin -> endMin, supporting overnight).
 *  - Overtime = user-entered OT minutes on top of the shift.
 *  - Night differential window 22:00–06:00 applies across [shiftStart, shiftStart + regular + OT),
 *    each minute counted once.
 *  - Holiday pay: user selects Normal (NONE), +30% (SPECIAL_30), or Double Pay (DOUBLE_200)
 *    for regular hours on that duty day.
 */

export const ND_START_MIN = 22 * 60;
export const ND_END_MIN = 6 * 60;

export type HolidayPayType = 'NONE' | 'SPECIAL_30' | 'DOUBLE_200';

export function holidayPayLabel(type: HolidayPayType): string {
  switch (type) {
    case 'SPECIAL_30':
      return '+30% Holiday';
    case 'DOUBLE_200':
      return 'Double Pay (2×)';
    default:
      return 'Normal';
  }
}

export function defaultHolidayPayFor(
  holidayType: 'REGULAR' | 'SPECIAL_NON_WORKING' | 'SPECIAL_WORKING' | 'OTHER' | null | undefined,
): HolidayPayType {
  if (holidayType === 'REGULAR') return 'DOUBLE_200';
  if (holidayType === 'SPECIAL_NON_WORKING') return 'SPECIAL_30';
  return 'NONE';
}

export interface DutyInput {
  workDate: DateStr;
  startMin: number;
  endMin: number;
  otMinutes: number;
  holidayPay: HolidayPayType;
}

export interface DutyMetrics {
  workedMinutes: number;
  regularMinutes: number;
  overtimeMinutes: number;
  nightDiffMinutes: number;
  isOvernight: boolean;
  holidayPay: HolidayPayType;
}

function overlap(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  return Math.max(0, Math.min(aEnd, bEnd) - Math.max(aStart, bStart));
}

/** Minutes of [start,end) (absolute) that fall in any 22:00–06:00 window. */
export function nightMinutesAbs(start: number, end: number): number {
  if (end <= start) return 0;
  let total = 0;
  const startDay = dateOf(fromAbsMinutes(start));
  let windowStart = toAbsMinutes(combine(startDay, ND_START_MIN)) - 1440;
  while (windowStart < end) {
    const windowEnd = windowStart + (1440 - ND_START_MIN) + ND_END_MIN;
    total += overlap(start, end, windowStart, windowEnd);
    windowStart += 1440;
  }
  return total;
}

export function validateDutyInput(input: DutyInput): string | null {
  if (!isValidDate(input.workDate)) return 'Invalid work date.';
  for (const v of [input.startMin, input.endMin]) {
    if (!Number.isInteger(v) || v < 0 || v > 1439) {
      return 'Shift times must be valid hours and minutes.';
    }
  }
  if (input.startMin === input.endMin) {
    return 'Start and end time cannot be the same.';
  }
  if (!Number.isFinite(input.otMinutes) || input.otMinutes < 0 || input.otMinutes > 720) {
    return 'Overtime must be between 0 and 12 hours.';
  }
  return null;
}

export function computeDuty(input: DutyInput): DutyMetrics {
  const err = validateDutyInput(input);
  if (err) throw new Error(err);

  const regularMinutes = shiftDurationMinutes(input.startMin, input.endMin);
  const overtimeMinutes = Math.round(input.otMinutes);
  const workedMinutes = regularMinutes + overtimeMinutes;

  const startAbs = toAbsMinutes(combine(input.workDate, input.startMin));
  const nightDiffMinutes = nightMinutesAbs(startAbs, startAbs + workedMinutes);

  return {
    workedMinutes,
    regularMinutes,
    overtimeMinutes,
    nightDiffMinutes,
    isOvernight: isOvernight(input.startMin, input.endMin),
    holidayPay: input.holidayPay,
  };
}
