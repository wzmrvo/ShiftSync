import {
  AndroidImportance,
  SchedulableTriggerInputTypes,
  cancelAllScheduledNotificationsAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { Platform } from 'react-native';

import { paydaysBetween } from '@/core/cutoffs';
import { addDays, formatTime12, scheduledInterval, todayLocal } from '@/core/time';
import { getSettings } from '@/db/repos/profiles';
import { listShifts } from '@/db/repos/shifts';
import type { Db } from '@/db/types';

const CHANNEL_ID = 'shiftsync-reminders';

let handlerConfigured = false;
export function configureNotificationHandler() {
  if (handlerConfigured || Platform.OS === 'web') return;
  handlerConfigured = true;
  setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function ensureNotificationChannel() {
  if (Platform.OS !== 'android') return;
  await setNotificationChannelAsync(CHANNEL_ID, {
    name: 'ShiftSync Reminders',
    importance: AndroidImportance.HIGH,
    sound: 'default',
  });
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    await ensureNotificationChannel();
    const current = await getPermissionsAsync();
    if (current.granted) return true;
    const req = await requestPermissionsAsync();
    return req.granted;
  } catch {
    return false;
  }
}

function parseNaiveToLocalDate(dt: string): Date {
  const [datePart, timePart] = dt.split('T');
  const [y, m, d] = datePart.split('-').map(Number);
  const [h, min] = timePart.split(':').map(Number);
  return new Date(y, m - 1, d, h, min, 0, 0);
}

export async function rescheduleReminders(db: Db, profileId: string): Promise<number> {
  if (Platform.OS === 'web') return 0;
  try {
    const perms = await getPermissionsAsync();
    if (!perms.granted) return 0;
    await ensureNotificationChannel();
    await cancelAllScheduledNotificationsAsync();

    const settings = await getSettings(db, profileId);
    const now = Date.now();
    const today = todayLocal();
    let count = 0;

    if (settings.shiftReminderMinutes !== null && settings.shiftReminderMinutes >= 0) {
      const shifts = await listShifts(db, profileId, today, addDays(today, 14));
      for (const s of shifts) {
        const interval = scheduledInterval(s.workDate, s.startMin, s.endMin);
        const startDate = parseNaiveToLocalDate(interval.start);
        const fireAt = new Date(startDate.getTime() - settings.shiftReminderMinutes * 60000);
        if (fireAt.getTime() <= now + 5000) continue;
        await scheduleNotificationAsync({
          content: {
            title: `Upcoming duty: ${s.name}`,
            body: `Starts at ${formatTime12(s.startMin)} (${s.workDate})`,
            data: { type: 'shift', shiftId: s.id },
          },
          trigger: {
            type: SchedulableTriggerInputTypes.DATE,
            date: fireAt,
            ...(Platform.OS === 'android' ? { channelId: CHANNEL_ID } : {}),
          },
        });
        count++;
      }
    }

    if (settings.paydayReminders) {
      const paydays = paydaysBetween(today, addDays(today, 45)).slice(0, 2);
      for (const p of paydays) {
        const fireAt = parseNaiveToLocalDate(`${p.date}T09:00`);
        if (fireAt.getTime() <= now + 5000) continue;
        await scheduleNotificationAsync({
          content: {
            title: 'Payday Reminder',
            body: `Expected payday for ${p.period.label}. Open ShiftSync to review your salary estimate.`,
            data: { type: 'payday', periodKey: p.period.key },
          },
          trigger: {
            type: SchedulableTriggerInputTypes.DATE,
            date: fireAt,
            ...(Platform.OS === 'android' ? { channelId: CHANNEL_ID } : {}),
          },
        });
        count++;
      }
    }

    return count;
  } catch {
    return 0;
  }
}
