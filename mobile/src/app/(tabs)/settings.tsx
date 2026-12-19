import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { getDb } from '@/db/client';
import { countHolidays, getLastHolidaySync } from '@/db/repos/holidays';
import { createProfile, deleteProfile } from '@/db/repos/profiles';
import {
  exportBackupFile,
  pickAndReadBackupFile,
  restoreBackupPayload,
} from '@/services/backup';
import { requestNotificationPermission, rescheduleReminders } from '@/services/notifications';
import { useAppStore } from '@/store/useAppStore';
import {
  Button,
  Card,
  Chip,
  Divider,
  Screen,
  SectionHeader,
  SegmentedControl,
  confirmAction,
  showAlert,
} from '@/ui/components';
import { useAppTheme } from '@/ui/theme';

const REMINDER_OPTIONS: { label: string; value: number | null }[] = [
  { label: 'Off', value: null },
  { label: '15m', value: 15 },
  { label: '30m', value: 30 },
  { label: '1h', value: 60 },
  { label: '2h', value: 120 },
];

export default function SettingsScreen() {
  const { colors } = useAppTheme();
  const profile = useAppStore((s) => s.activeProfile);
  const settings = useAppStore((s) => s.settings);
  const dataVersion = useAppStore((s) => s.dataVersion);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const refreshHolidays = useAppStore((s) => s.refreshHolidays);
  const refreshMeta = useAppStore((s) => s.refreshMeta);
  const switchProfile = useAppStore((s) => s.switchProfile);

  const [holidayCount, setHolidayCount] = useState(0);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [busySync, setBusySync] = useState(false);
  const [busyBackup, setBusyBackup] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const db = await getDb();
      const [c, sync] = await Promise.all([countHolidays(db), getLastHolidaySync(db)]);
      if (active) {
        setHolidayCount(c);
        setLastSync(sync);
      }
    })();
    return () => {
      active = false;
    };
  }, [dataVersion]);

  const handleNotificationToggle = async (
    patch: Partial<{ shiftReminderMinutes: number | null; paydayReminders: boolean }>,
  ) => {
    const enabling =
      (patch.shiftReminderMinutes !== undefined && patch.shiftReminderMinutes !== null) ||
      patch.paydayReminders === true;
    if (enabling) {
      await requestNotificationPermission();
    }
    await updateSettings(patch);
  };

  const handleHolidayRefresh = async () => {
    setBusySync(true);
    try {
      const res = await refreshHolidays();
      showAlert(
        res.ok ? 'Holidays Updated' : 'Offline Notice',
        res.ok
          ? `Updated ${res.syncedCount} Philippine holidays for ${res.years.join(' & ')}.`
          : res.error ?? 'Could not connect right now. Cached holidays remain available.',
      );
    } finally {
      setBusySync(false);
    }
  };

  const handleExport = async (scope: 'all' | string) => {
    setBusyBackup(true);
    try {
      const db = await getDb();
      await exportBackupFile(db, scope);
    } catch (e) {
      showAlert('Backup Error', (e as Error).message);
    } finally {
      setBusyBackup(false);
    }
  };

  const handleRestore = async () => {
    setBusyBackup(true);
    try {
      const backup = await pickAndReadBackupFile();
      if (!backup) return;
      const profileCount = backup.tables.profiles.length;
      const shiftCount = backup.tables.shifts.length;
      const slipCount = backup.tables.payslips.length;

      confirmAction(
        'Restore Backup',
        `Backup from ${backup.exportedAt.slice(0, 10)} (${profileCount} profile(s), ${shiftCount} duty day(s), ${slipCount} payslip(s)). Restore this data?`,
        async () => {
          const db = await getDb();
          const res = await restoreBackupPayload(
            db,
            backup,
            backup.scope === 'all' ? 'replace_all' : 'merge',
          );
          await refreshMeta();
          if (profile) void rescheduleReminders(db, profile.id);
          showAlert('Restored', `Restored ${res.profilesRestored} profile(s).`);
        },
        'Restore',
      );
    } catch (e) {
      showAlert('Restore Failed', (e as Error).message);
    } finally {
      setBusyBackup(false);
    }
  };

  const handleClearProfileData = () => {
    if (!profile) return;
    confirmAction(
      'Clear My Data',
      `Erase all duty days, stations, pay rates, and payslips for "${profile.name}"? Export a backup first if you want to keep them.`,
      async () => {
        const db = await getDb();
        const fresh = await createProfile(db, {
          name: profile.name,
          employeeNo: profile.employeeNo,
          company: profile.company,
          branch: profile.branch,
          position: profile.position,
          color: profile.color,
        });
        await deleteProfile(db, profile.id);
        await switchProfile(fresh.id);
        showAlert('Cleared', 'Your profile data has been reset.');
      },
      'Clear Data',
    );
  };

  return (
    <Screen>
      {/* Profile Row */}
      <Card onPress={() => router.push('/profiles')}>
        <View style={styles.rowBetween}>
          <View style={styles.profileLeft}>
            <View style={[styles.avatar, { backgroundColor: profile?.color ?? colors.primary }]}>
              <Text style={styles.avatarText}>
                {(profile?.name ?? 'P').slice(0, 1).toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: colors.text }]}>{profile?.name}</Text>
              <Text style={[styles.muted, { color: colors.textMuted }]}>
                {[profile?.company, profile?.branch, profile?.position].filter(Boolean).join(' · ') ||
                  'Manage profile & PIN lock'}
              </Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </View>
      </Card>

      {/* Main Setup */}
      <SectionHeader title="Work & Pay Setup" />
      <Card style={{ padding: 0, gap: 0 }}>
        <NavRow
          icon="cash-outline"
          title="Pay Rates & Deductions"
          subtitle="Hourly, OT, night diff, SSS / PhilHealth / Pag-IBIG"
          onPress={() => router.push('/rates')}
        />
        <Divider />
        <NavRow
          icon="business-outline"
          title="Stations & Duty Count"
          subtitle="Total days worked per station & custom stations"
          onPress={() => router.push('/stations')}
        />
        <Divider />
        <NavRow
          icon="layers-outline"
          title="Shift Presets"
          subtitle="Opening, Mid, Closing, Graveyard & custom shifts"
          onPress={() => router.push('/templates')}
        />
        <Divider />
        <NavRow
          icon="document-text-outline"
          title="Saved Payslips"
          subtitle="View, export PDF, or print saved cutoffs"
          onPress={() => router.push('/payslips')}
        />
      </Card>

      {/* Appearance */}
      <SectionHeader title="Appearance" />
      <SegmentedControl
        options={[
          { label: 'Auto', value: 'system' },
          { label: 'Light', value: 'light' },
          { label: 'Dark', value: 'dark' },
        ]}
        value={settings?.theme ?? 'system'}
        onChange={(theme) => void updateSettings({ theme })}
      />

      {/* Reminders */}
      <SectionHeader title="Reminders" />
      <Card>
        {Platform.OS === 'web' ? (
          <Text style={[styles.muted, { color: colors.textMuted }]}>
            Shift & payday reminders are available in the Android app.
          </Text>
        ) : (
          <>
            <Text style={[styles.muted, { color: colors.textMuted }]}>Remind me before a shift</Text>
            <View style={styles.chipRow}>
              {REMINDER_OPTIONS.map((opt) => (
                <Chip
                  key={String(opt.value)}
                  label={opt.label}
                  selected={settings?.shiftReminderMinutes === opt.value}
                  onPress={() => void handleNotificationToggle({ shiftReminderMinutes: opt.value })}
                />
              ))}
            </View>
            <Divider />
            <View style={styles.rowBetween}>
              <Text style={[styles.rowLabel, { color: colors.text }]}>Payday Reminders (19th & 4th)</Text>
              <Switch
                value={settings?.paydayReminders ?? true}
                onValueChange={(v) => void handleNotificationToggle({ paydayReminders: v })}
              />
            </View>
          </>
        )}
      </Card>

      {/* Philippine Holidays */}
      <SectionHeader title="Philippine Holidays" />
      <Card>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>
              {holidayCount} holidays saved offline
            </Text>
            <Text style={[styles.muted, { color: colors.textMuted }]}>
              {lastSync
                ? `Updated ${lastSync.slice(0, 10)}`
                : 'Includes 2026–2027 PH holidays'}
            </Text>
          </View>
          <Button
            title="Update"
            size="sm"
            variant="secondary"
            loading={busySync}
            onPress={handleHolidayRefresh}
          />
        </View>
      </Card>

      {/* Backup */}
      <SectionHeader title="Backup & Restore" />
      <Card>
        <Text style={[styles.muted, { color: colors.textMuted }]}>
          Your data stays on this phone. Save a backup file if you switch phones.
        </Text>
        <View style={styles.btnRow}>
          <Button
            title="Save Backup"
            size="sm"
            variant="secondary"
            icon="download-outline"
            loading={busyBackup}
            onPress={() => profile && void handleExport(profile.id)}
            style={{ flex: 1 }}
          />
          <Button
            title="Restore File"
            size="sm"
            variant="secondary"
            icon="folder-open-outline"
            loading={busyBackup}
            onPress={handleRestore}
            style={{ flex: 1 }}
          />
        </View>
      </Card>

      <Button title="Clear My Data" variant="danger" onPress={handleClearProfileData} />
    </Screen>
  );
}

function NavRow({
  icon,
  title,
  subtitle,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.navRow, pressed && { opacity: 0.7 }]}>
      <Ionicons name={icon} size={20} color={colors.text} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.navTitle, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.muted, { color: colors.textMuted }]}>{subtitle}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  profileLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  title: { fontSize: 16, fontWeight: '700' },
  muted: { fontSize: 13 },
  navRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  navTitle: { fontSize: 15, fontWeight: '600' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rowLabel: { fontSize: 14, fontWeight: '600', flex: 1 },
  btnRow: { flexDirection: 'row', gap: 8 },
});
