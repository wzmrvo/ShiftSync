import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { periodForDate } from '@/core/cutoffs';
import { holidayPayLabel } from '@/core/duty';
import { formatPeso } from '@/core/money';
import type { PayrollResult } from '@/core/payroll';
import {
  addDays,
  formatDate,
  formatDateShort,
  formatHours,
  formatTime12,
  shiftDurationMinutes,
  todayLocal,
} from '@/core/time';
import { getDb } from '@/db/client';
import { getNextHoliday, holidayTypeLabel, listHolidays, type Holiday } from '@/db/repos/holidays';
import { loadPayrollForPeriod } from '@/db/repos/payroll';
import {
  departmentLabel,
  listShifts,
  listTemplates,
  type Shift,
  type ShiftTemplate,
} from '@/db/repos/shifts';
import { listAssignmentsInRange, type StationAssignment } from '@/db/repos/stations';
import { useAppStore } from '@/store/useAppStore';
import { BrandMark } from '@/ui/BrandMark';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  MetricTile,
  Screen,
  SectionHeader,
} from '@/ui/components';
import { useAppTheme } from '@/ui/theme';

export default function HomeScreen() {
  const { colors } = useAppTheme();
  const profile = useAppStore((s) => s.activeProfile);
  const dataVersion = useAppStore((s) => s.dataVersion);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [todayShifts, setTodayShifts] = useState<Shift[]>([]);
  const [upcomingShifts, setUpcomingShifts] = useState<Shift[]>([]);
  const [todayHolidays, setTodayHolidays] = useState<Holiday[]>([]);
  const [nextHoliday, setNextHoliday] = useState<Holiday | null>(null);
  const [templates, setTemplates] = useState<ShiftTemplate[]>([]);
  const [assignments, setAssignments] = useState<StationAssignment[]>([]);
  const [payroll, setPayroll] = useState<PayrollResult | null>(null);

  const today = todayLocal();

  useEffect(() => {
    let active = true;
    (async () => {
      if (!profile) return;
      try {
        const db = await getDb();
        const horizon = addDays(today, 14);
        const period = periodForDate(today);

        const [shifts, tpls, assigns, holToday, holNext, pay] = await Promise.all([
          listShifts(db, profile.id, today, horizon),
          listTemplates(db, profile.id),
          listAssignmentsInRange(db, profile.id, today, horizon),
          listHolidays(db, today, today),
          getNextHoliday(db, addDays(today, 1)),
          loadPayrollForPeriod(db, profile.id, period),
        ]);

        if (!active) return;
        setTodayShifts(shifts.filter((s) => s.workDate === today));
        setUpcomingShifts(shifts.filter((s) => s.workDate > today).slice(0, 3));
        setTemplates(tpls);
        setAssignments(assigns);
        setTodayHolidays(holToday);
        setNextHoliday(holNext);
        setPayroll(pay);
      } finally {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [profile, today, dataVersion, reloadKey]);

  const subtitle =
    [profile?.company, profile?.branch].filter(Boolean).join(' · ') || 'Personal Shift Tracker';

  return (
    <Screen
      edges={['top', 'bottom']}
      loading={loading}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        setReloadKey((k) => k + 1);
      }}>
      {/* Branded Top Bar */}
      <View style={styles.topRow}>
        <BrandMark size={40} subtitle={subtitle} />
        <Pressable
          onPress={() => router.push('/profiles')}
          style={[
            styles.profilePill,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={[styles.avatarDot, { backgroundColor: profile?.color ?? colors.primary }]} />
          <Text style={[styles.profileName, { color: colors.text }]} numberOfLines={1}>
            {profile?.name ?? 'Profile'}
          </Text>
          <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
        </Pressable>
      </View>

      {/* Today's Duty */}
      <Card>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[styles.kicker, { color: colors.textMuted }]}>TODAY</Text>
            <Text style={[styles.todayTitle, { color: colors.text }]}>{formatDate(today)}</Text>
          </View>
          <Button
            title="+ Log Duty"
            size="sm"
            onPress={() => router.push({ pathname: '/shift-editor', params: { date: today } })}
          />
        </View>

        {todayHolidays.length > 0 ? (
          <View style={styles.badgesRow}>
            {todayHolidays.map((h) => (
              <Badge
                key={`${h.date}-${h.name}`}
                label={`${h.name} · ${holidayTypeLabel(h.type)}`}
                tone="danger"
              />
            ))}
          </View>
        ) : null}

        {todayShifts.length > 0 ? (
          <View style={{ gap: 8 }}>
            {todayShifts.map((s) => {
              const sAssigns = assignments.filter((a) => a.shiftId === s.id);
              const baseMins = shiftDurationMinutes(s.startMin, s.endMin);
              return (
                <Pressable
                  key={s.id}
                  onPress={() => router.push({ pathname: '/shift-editor', params: { id: s.id } })}
                  style={[
                    styles.shiftItem,
                    { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                  ]}>
                  <View style={[styles.colorBar, { backgroundColor: s.color }]} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={styles.badgesRow}>
                      <Text style={[styles.shiftName, { color: colors.text }]}>{s.name}</Text>
                      {s.holidayPay !== 'NONE' ? (
                        <Badge
                          label={holidayPayLabel(s.holidayPay)}
                          tone={s.holidayPay === 'DOUBLE_200' ? 'danger' : 'warning'}
                        />
                      ) : null}
                      {s.department ? (
                        <Badge label={departmentLabel(s.department)} tone="neutral" />
                      ) : null}
                    </View>
                    <Text style={[styles.muted, { color: colors.textMuted }]}>
                      {formatTime12(s.startMin)} – {formatTime12(s.endMin)} · {formatHours(baseMins)}
                      {s.otMinutes > 0 ? ` + ${formatHours(s.otMinutes)} OT` : ''}
                    </Text>
                    {sAssigns.length > 0 ? (
                      <Text style={[styles.stationText, { color: colors.text }]}>
                        {sAssigns.map((a) => a.stationName).join(' · ')}
                      </Text>
                    ) : null}
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                </Pressable>
              );
            })}
          </View>
        ) : (
          <View style={{ gap: 8 }}>
            <Text style={[styles.muted, { color: colors.textMuted }]}>
              No duty logged for today. Tap a preset to log quickly:
            </Text>
            <View style={styles.presetGrid}>
              {templates.map((t) => (
                <Pressable
                  key={t.id}
                  onPress={() =>
                    router.push({
                      pathname: '/shift-editor',
                      params: { date: today, presetId: t.id },
                    })
                  }
                  style={({ pressed }) => [
                    styles.presetChip,
                    { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                    pressed && { opacity: 0.75 },
                  ]}>
                  <View style={[styles.dot, { backgroundColor: t.color }]} />
                  <Text style={[styles.presetText, { color: colors.text }]} numberOfLines={1}>
                    {t.name}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
      </Card>

      {/* Current Cutoff Salary Summary */}
      {payroll ? (
        <Card onPress={() => router.push('/(tabs)/salary')}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.kicker, { color: colors.textMuted }]}>CURRENT CUTOFF</Text>
              <Text style={[styles.periodTitle, { color: colors.text }]}>
                {payroll.period.label}
              </Text>
            </View>
            <Badge label={`Payday ${formatDateShort(payroll.period.payday)}`} tone="success" />
          </View>

          <Text style={[styles.netBig, { color: colors.text }]}>{formatPeso(payroll.netPay)}</Text>

          <View style={styles.metricsRow}>
            <MetricTile label="Duty Days" value={String(payroll.totals.daysWorked)} />
            <MetricTile label="Hours" value={formatHours(payroll.totals.workedMinutes)} />
            <MetricTile
              label="Holiday / OT"
              value={
                payroll.totals.holidayDays > 0
                  ? `${payroll.totals.holidayDays} hol · ${formatHours(payroll.totals.overtimeMinutes)}`
                  : formatHours(payroll.totals.overtimeMinutes)
              }
            />
          </View>

          {payroll.warnings.length > 0 ? (
            <Pressable onPress={() => router.push('/rates')} style={styles.warnRow}>
              <Text style={[styles.warnText, { color: colors.accent }]} numberOfLines={1}>
                {payroll.warnings[0]}
              </Text>
              <Ionicons name="chevron-forward" size={14} color={colors.accent} />
            </Pressable>
          ) : null}
        </Card>
      ) : null}

      {/* Quick Tools */}
      <SectionHeader title="Quick Access" />
      <View style={styles.toolsGrid}>
        <ToolTile
          icon="business-outline"
          label="Stations & Count"
          onPress={() => router.push('/stations')}
        />
        <ToolTile
          icon="cash-outline"
          label="Pay Rates"
          onPress={() => router.push('/rates')}
        />
        <ToolTile
          icon="document-text-outline"
          label="Saved Payslips"
          onPress={() => router.push('/payslips')}
        />
        <ToolTile
          icon="layers-outline"
          label="Shift Presets"
          onPress={() => router.push('/templates')}
        />
      </View>

      {/* Upcoming Shifts */}
      <SectionHeader
        title="Upcoming Duties"
        actionLabel="Calendar"
        onAction={() => router.push('/(tabs)/calendar')}
      />
      {upcomingShifts.length === 0 ? (
        <EmptyState
          icon="calendar-outline"
          title="No upcoming shifts"
          message="Plan your week on the Calendar tab."
          actionLabel="Open Calendar"
          onAction={() => router.push('/(tabs)/calendar')}
        />
      ) : (
        <View style={{ gap: 8 }}>
          {upcomingShifts.map((s) => {
            const sAssigns = assignments.filter((a) => a.shiftId === s.id);
            return (
              <Card
                key={s.id}
                onPress={() => router.push({ pathname: '/shift-editor', params: { id: s.id } })}>
                <View style={styles.upcomingRow}>
                  <View style={[styles.colorBar, { backgroundColor: s.color }]} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={styles.badgesRow}>
                      <Text style={[styles.shiftName, { color: colors.text }]}>{s.name}</Text>
                      {s.holidayPay !== 'NONE' ? (
                        <Badge
                          label={holidayPayLabel(s.holidayPay)}
                          tone={s.holidayPay === 'DOUBLE_200' ? 'danger' : 'warning'}
                        />
                      ) : null}
                    </View>
                    <Text style={[styles.muted, { color: colors.textMuted }]}>
                      {formatDate(s.workDate)} · {formatTime12(s.startMin)}–{formatTime12(s.endMin)}
                    </Text>
                    {sAssigns.length > 0 ? (
                      <Text style={[styles.stationText, { color: colors.text }]}>
                        {sAssigns.map((a) => a.stationName).join(' · ')}
                      </Text>
                    ) : null}
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                </View>
              </Card>
            );
          })}
        </View>
      )}

      {/* Next PH Holiday */}
      {nextHoliday ? (
        <Card onPress={() => router.push('/(tabs)/calendar')}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.kicker, { color: colors.danger }]}>UPCOMING PH HOLIDAY</Text>
              <Text style={[styles.shiftName, { color: colors.text }]}>{nextHoliday.name}</Text>
              <Text style={[styles.muted, { color: colors.textMuted }]}>
                {formatDate(nextHoliday.date)} · {holidayTypeLabel(nextHoliday.type)}
              </Text>
            </View>
            <Ionicons name="flag-outline" size={20} color={colors.danger} />
          </View>
        </Card>
      ) : null}
    </Screen>
  );
}

function ToolTile({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.toolTile,
        { backgroundColor: colors.surface, borderColor: colors.border },
        pressed && { opacity: 0.78 },
      ]}>
      <Ionicons name={icon} size={20} color={colors.text} />
      <Text style={[styles.toolLabel, { color: colors.text }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  profilePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: 140,
    flexShrink: 0,
  },
  avatarDot: { width: 9, height: 9, borderRadius: 4.5 },
  profileName: { fontSize: 13, fontWeight: '600', flexShrink: 1 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  todayTitle: { fontSize: 18, fontWeight: '800', marginTop: 1 },
  badgesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  shiftItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  upcomingRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  colorBar: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  shiftName: { fontSize: 15, fontWeight: '700' },
  muted: { fontSize: 13 },
  stationText: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  presetText: { fontSize: 13, fontWeight: '600' },
  periodTitle: { fontSize: 15, fontWeight: '700', marginTop: 1 },
  netBig: { fontSize: 30, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -0.5 },
  metricsRow: { flexDirection: 'row', gap: 8 },
  warnRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingTop: 2 },
  warnText: { fontSize: 12, fontWeight: '700', flex: 1 },
  toolsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  toolTile: {
    width: '48%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 13,
    borderRadius: 12,
    borderWidth: 1,
  },
  toolLabel: { fontSize: 13, fontWeight: '700', flexShrink: 1 },
});
