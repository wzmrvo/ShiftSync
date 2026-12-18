/**
 * Money is handled as integer centavos to avoid floating point drift.
 * Rounding rule (documented assumption): half-up to the nearest centavo.
 */

export type Centavos = number;

export function toCentavos(pesos: number): Centavos {
  if (!Number.isFinite(pesos)) throw new Error('Invalid amount');
  // Round via string-safe epsilon to avoid 1.005 * 100 = 100.4999 issues.
  return Math.round((pesos + Math.sign(pesos) * 1e-9) * 100);
}

export function fromCentavos(c: Centavos): number {
  return c / 100;
}

/** Half-up rounding of a fractional centavo value. */
export function roundCentavos(value: number): Centavos {
  return Math.sign(value) * Math.round(Math.abs(value) + 1e-9);
}

/** Earnings for `minutes` worked at `ratePerHour` centavos/hour, rounded half-up. */
export function earningsFor(minutes: number, ratePerHourCentavos: Centavos): Centavos {
  return roundCentavos((minutes * ratePerHourCentavos) / 60);
}

/** Split a monthly amount across two cutoffs: 1st = half rounded down, 2nd takes remainder. */
export function splitMonthly(total: Centavos): { first: Centavos; second: Centavos } {
  const first = Math.floor(total / 2);
  return { first, second: total - first };
}

export function formatPeso(c: Centavos): string {
  const neg = c < 0;
  const abs = Math.abs(c);
  const whole = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const cents = String(abs % 100).padStart(2, '0');
  return `${neg ? '-' : ''}₱${whole}.${cents}`;
}

/** Parse user-entered peso text like "1,234.5" into centavos; null when invalid. */
export function parsePesoInput(text: string): Centavos | null {
  const cleaned = text.replace(/[₱,\s]/g, '');
  if (cleaned === '' || !/^-?\d*(\.\d{0,2})?$/.test(cleaned) || cleaned === '.' || cleaned === '-') {
    return null;
  }
  return toCentavos(Number(cleaned));
}

export function centavosToInput(c: Centavos): string {
  return (c / 100).toFixed(2);
}
