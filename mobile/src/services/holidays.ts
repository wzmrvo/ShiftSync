import { nowIso, type Db } from '@/db/types';
import { setMeta } from '@/db/repos/profiles';
import { upsertHolidays, type HolidayInput, type HolidayType } from '@/db/repos/holidays';

/**
 * Bundled official Philippine holidays (cached locally for offline operation):
 *  - 2026: Proclamation No. 1006 (plus Eid'l Fitr Proc. 1189 & Eid'l Adha Proc. 1264)
 *  - 2027: Proclamation No. 1427 (note: 2027 Eid'l Fitr / Eid'l Adha dates require separate proclamation)
 */
export const BUNDLED_PH_HOLIDAYS: HolidayInput[] = [
  // 2026 Regular Holidays
  { date: '2026-01-01', name: "New Year's Day", type: 'REGULAR', source: 'Proclamation No. 1006 (2026)' },
  { date: '2026-03-20', name: "Eid'l Fitr", type: 'REGULAR', source: 'Proclamation No. 1189 (2026)' },
  { date: '2026-04-02', name: 'Maundy Thursday', type: 'REGULAR', source: 'Proclamation No. 1006 (2026)' },
  { date: '2026-04-03', name: 'Good Friday', type: 'REGULAR', source: 'Proclamation No. 1006 (2026)' },
  { date: '2026-04-09', name: 'Araw ng Kagitingan', type: 'REGULAR', source: 'Proclamation No. 1006 (2026)' },
  { date: '2026-05-01', name: 'Labor Day', type: 'REGULAR', source: 'Proclamation No. 1006 (2026)' },
  { date: '2026-05-27', name: "Eid'l Adha", type: 'REGULAR', source: 'Proclamation No. 1264 (2026)' },
  { date: '2026-06-12', name: 'Independence Day', type: 'REGULAR', source: 'Proclamation No. 1006 (2026)' },
  { date: '2026-08-31', name: 'National Heroes Day', type: 'REGULAR', source: 'Proclamation No. 1006 (2026)' },
  { date: '2026-11-30', name: 'Bonifacio Day', type: 'REGULAR', source: 'Proclamation No. 1006 (2026)' },
  { date: '2026-12-25', name: 'Christmas Day', type: 'REGULAR', source: 'Proclamation No. 1006 (2026)' },
  { date: '2026-12-30', name: 'Rizal Day', type: 'REGULAR', source: 'Proclamation No. 1006 (2026)' },
  // 2026 Special Non-Working Days
  { date: '2026-02-17', name: 'Chinese New Year', type: 'SPECIAL_NON_WORKING', source: 'Proclamation No. 1006 (2026)' },
  { date: '2026-04-04', name: 'Black Saturday', type: 'SPECIAL_NON_WORKING', source: 'Proclamation No. 1006 (2026)' },
  { date: '2026-08-21', name: 'Ninoy Aquino Day', type: 'SPECIAL_NON_WORKING', source: 'Proclamation No. 1006 (2026)' },
  { date: '2026-11-01', name: "All Saints' Day", type: 'SPECIAL_NON_WORKING', source: 'Proclamation No. 1006 (2026)' },
  { date: '2026-11-02', name: "All Souls' Day", type: 'SPECIAL_NON_WORKING', source: 'Proclamation No. 1006 (2026)' },
  { date: '2026-12-08', name: 'Feast of the Immaculate Conception of Mary', type: 'SPECIAL_NON_WORKING', source: 'Proclamation No. 1006 (2026)' },
  { date: '2026-12-24', name: 'Christmas Eve', type: 'SPECIAL_NON_WORKING', source: 'Proclamation No. 1006 (2026)' },
  { date: '2026-12-31', name: 'Last Day of the Year', type: 'SPECIAL_NON_WORKING', source: 'Proclamation No. 1006 (2026)' },
  // 2026 Special Working Day
  { date: '2026-02-25', name: 'EDSA People Power Revolution Anniversary', type: 'SPECIAL_WORKING', source: 'Proclamation No. 1006 (2026)' },

  // 2027 Regular Holidays
  { date: '2027-01-01', name: "New Year's Day", type: 'REGULAR', source: 'Proclamation No. 1427 (2027)' },
  { date: '2027-03-25', name: 'Maundy Thursday', type: 'REGULAR', source: 'Proclamation No. 1427 (2027)' },
  { date: '2027-03-26', name: 'Good Friday', type: 'REGULAR', source: 'Proclamation No. 1427 (2027)' },
  { date: '2027-04-09', name: 'Araw ng Kagitingan', type: 'REGULAR', source: 'Proclamation No. 1427 (2027)' },
  { date: '2027-05-01', name: 'Labor Day', type: 'REGULAR', source: 'Proclamation No. 1427 (2027)' },
  { date: '2027-06-12', name: 'Independence Day', type: 'REGULAR', source: 'Proclamation No. 1427 (2027)' },
  { date: '2027-08-30', name: 'National Heroes Day', type: 'REGULAR', source: 'Proclamation No. 1427 (2027)' },
  { date: '2027-11-30', name: 'Bonifacio Day', type: 'REGULAR', source: 'Proclamation No. 1427 (2027)' },
  { date: '2027-12-25', name: 'Christmas Day', type: 'REGULAR', source: 'Proclamation No. 1427 (2027)' },
  { date: '2027-12-30', name: 'Rizal Day', type: 'REGULAR', source: 'Proclamation No. 1427 (2027)' },
  // 2027 Special Non-Working Days
  { date: '2027-02-06', name: 'Chinese New Year', type: 'SPECIAL_NON_WORKING', source: 'Proclamation No. 1427 (2027)' },
  { date: '2027-03-27', name: 'Black Saturday', type: 'SPECIAL_NON_WORKING', source: 'Proclamation No. 1427 (2027)' },
  { date: '2027-08-21', name: 'Ninoy Aquino Day', type: 'SPECIAL_NON_WORKING', source: 'Proclamation No. 1427 (2027)' },
  { date: '2027-11-01', name: "All Saints' Day", type: 'SPECIAL_NON_WORKING', source: 'Proclamation No. 1427 (2027)' },
  { date: '2027-11-02', name: "All Souls' Day", type: 'SPECIAL_NON_WORKING', source: 'Proclamation No. 1427 (2027)' },
  { date: '2027-12-08', name: 'Feast of the Immaculate Conception of Mary', type: 'SPECIAL_NON_WORKING', source: 'Proclamation No. 1427 (2027)' },
  { date: '2027-12-24', name: 'Christmas Eve', type: 'SPECIAL_NON_WORKING', source: 'Proclamation No. 1427 (2027)' },
  { date: '2027-12-31', name: 'Last Day of the Year', type: 'SPECIAL_NON_WORKING', source: 'Proclamation No. 1427 (2027)' },
  // 2027 Special Working Day
  { date: '2027-02-25', name: 'EDSA People Power Revolution Anniversary', type: 'SPECIAL_WORKING', source: 'Proclamation No. 1427 (2027)' },
];

export async function seedBundledHolidays(db: Db): Promise<number> {
  return upsertHolidays(db, BUNDLED_PH_HOLIDAYS, false);
}

interface NagerHoliday {
  date: string;
  localName?: string;
  name?: string;
  types?: string[];
}

function mapNagerType(types?: string[]): HolidayType {
  if (!types || types.length === 0) return 'OTHER';
  if (types.includes('Public')) return 'REGULAR';
  if (types.includes('Optional') || types.includes('Observance')) return 'SPECIAL_NON_WORKING';
  return 'OTHER';
}

export interface HolidaySyncResult {
  ok: boolean;
  syncedCount: number;
  years: number[];
  error?: string;
}

export async function refreshHolidaysOnline(
  db: Db,
  years?: number[],
  fetchImpl: typeof fetch = fetch,
): Promise<HolidaySyncResult> {
  const nowYear = new Date().getFullYear();
  const targetYears = years && years.length > 0 ? years : [nowYear, nowYear + 1];
  const collected: HolidayInput[] = [];

  for (const year of targetYears) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetchImpl(`https://date.nager.at/api/v3/PublicHolidays/${year}/PH`, {
        signal: controller.signal,
      });
      if (!res.ok) {
        return {
          ok: false,
          syncedCount: 0,
          years: targetYears,
          error: `Holiday API returned HTTP ${res.status} for ${year}. Cached offline holidays kept intact.`,
        };
      }
      const data = (await res.json()) as unknown;
      if (!Array.isArray(data)) {
        return {
          ok: false,
          syncedCount: 0,
          years: targetYears,
          error: `Unexpected response format for ${year}. Cached offline holidays kept intact.`,
        };
      }
      for (const item of data as NagerHoliday[]) {
        if (!item || typeof item.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.date)) {
          continue;
        }
        const name = (item.localName || item.name || '').trim();
        if (!name) continue;
        collected.push({
          date: item.date,
          name,
          type: mapNagerType(item.types),
          source: `Online sync (Nager.Date ${year})`,
        });
      }
    } catch (e) {
      const msg = (e as Error)?.name === 'AbortError' ? 'Request timed out' : (e as Error)?.message ?? 'Network error';
      return {
        ok: false,
        syncedCount: 0,
        years: targetYears,
        error: `Offline or unreachable (${msg}). Cached offline holidays kept intact.`,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  if (collected.length > 0) {
    await upsertHolidays(db, collected, true);
    await setMeta(db, 'holidays_last_sync', nowIso());
  }
  return { ok: true, syncedCount: collected.length, years: targetYears };
}
