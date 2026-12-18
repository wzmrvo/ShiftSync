/**
 * Pure date/time helpers. ShiftSync stores all times as *local naive* strings
 * ("YYYY-MM-DD" for dates, "YYYY-MM-DDTHH:mm" for date-times) because the app is
 * single-timezone (Philippines, no DST). Arithmetic converts them to absolute
 * minute counts using UTC math so results never depend on device timezone/DST.
 */

export type DateStr = string; // YYYY-MM-DD
export type DateTimeStr = string; // YYYY-MM-DDTHH:mm

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
const TIME_RE = /^(\d{1,2}):(\d{2})$/;

export const MINUTES_PER_DAY = 1440;

const pad = (n: number) => String(n).padStart(2, '0');

export function isValidDate(s: string): boolean {
  const m = DATE_RE.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1) return false;
  return d <= daysInMonth(y, mo);
}

export function isValidDateTime(s: string): boolean {
  const m = DATETIME_RE.exec(s);
  if (!m) return false;
  const h = Number(m[4]);
  const mi = Number(m[5]);
  return isValidDate(`${m[1]}-${m[2]}-${m[3]}`) && h < 24 && mi < 60;
}

export function daysInMonth(year: number, month1: number): number {
  return new Date(Date.UTC(year, month1, 0)).getUTCDate();
}

/** "HH:mm" -> minutes from midnight (0..1439). Throws on invalid input. */
export function parseTime(hhmm: string): number {
  const m = TIME_RE.exec(hhmm.trim());
  if (!m) throw new Error(`Invalid time "${hhmm}"`);
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) throw new Error(`Invalid time "${hhmm}"`);
  return h * 60 + mi;
}

export function formatTime(minutesOfDay: number): string {
  const m = ((minutesOfDay % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

/** 12-hour display, e.g. "6:00 AM". */
export function formatTime12(minutesOfDay: number): string {
  const m = ((minutesOfDay % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const h = Math.floor(m / 60);
  const suffix = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad(m % 60)} ${suffix}`;
}

/** Absolute minutes since epoch for a naive local date-time. */
export function toAbsMinutes(dt: DateTimeStr): number {
  const m = DATETIME_RE.exec(dt);
  if (!m) throw new Error(`Invalid date-time "${dt}"`);
  return (
    Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5])) / 60000
  );
}

export function fromAbsMinutes(abs: number): DateTimeStr {
  const d = new Date(abs * 60000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(
    d.getUTCHours(),
  )}:${pad(d.getUTCMinutes())}`;
}

export function dateOf(dt: DateTimeStr): DateStr {
  return dt.slice(0, 10);
}

export function timeOf(dt: DateTimeStr): number {
  return parseTime(dt.slice(11, 16));
}

export function combine(date: DateStr, minutesOfDay: number): DateTimeStr {
  return fromAbsMinutes(toAbsMinutes(`${date}T00:00`) + minutesOfDay);
}

export function addDays(date: DateStr, days: number): DateStr {
  return dateOf(fromAbsMinutes(toAbsMinutes(`${date}T00:00`) + days * MINUTES_PER_DAY));
}

export function diffMinutes(a: DateTimeStr, b: DateTimeStr): number {
  return toAbsMinutes(b) - toAbsMinutes(a);
}

/** Duration in minutes of a start/end time-of-day pair; end <= start means overnight. */
export function shiftDurationMinutes(startMin: number, endMin: number): number {
  const d = endMin - startMin;
  return d > 0 ? d : d + MINUTES_PER_DAY;
}

export function isOvernight(startMin: number, endMin: number): boolean {
  return endMin <= startMin;
}

/** Scheduled interval for a shift that starts on `workDate`. */
export function scheduledInterval(
  workDate: DateStr,
  startMin: number,
  endMin: number,
): { start: DateTimeStr; end: DateTimeStr } {
  const start = combine(workDate, startMin);
  const end = fromAbsMinutes(toAbsMinutes(start) + shiftDurationMinutes(startMin, endMin));
  return { start, end };
}

export function dayOfWeek(date: DateStr): number {
  return new Date(toAbsMinutes(`${date}T00:00`) * 60000).getUTCDay();
}

export function monthKey(date: DateStr): string {
  return date.slice(0, 7);
}

/** Today's local date/time from the device clock. */
export function nowLocal(now: Date = new Date()): DateTimeStr {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(
    now.getHours(),
  )}:${pad(now.getMinutes())}`;
}

export function todayLocal(now: Date = new Date()): DateStr {
  return nowLocal(now).slice(0, 10);
}

export function makeDate(year: number, month1: number, day: number): DateStr {
  return `${year}-${pad(month1)}-${pad(day)}`;
}

export function formatHours(minutes: number): string {
  const h = Math.floor(Math.abs(minutes) / 60);
  const m = Math.abs(minutes) % 60;
  const sign = minutes < 0 ? '-' : '';
  if (m === 0) return `${sign}${h}h`;
  if (h === 0) return `${sign}${m}m`;
  return `${sign}${h}h ${m}m`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatDate(date: DateStr): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${DOW[dayOfWeek(date)]}, ${MONTHS[m - 1]} ${d}, ${y}`;
}

export function formatDateShort(date: DateStr): string {
  const [, m, d] = date.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

export function formatMonth(year: number, month1: number): string {
  return `${MONTHS_LONG[month1 - 1]} ${year}`;
}

export const WEEKDAY_LABELS = DOW;
