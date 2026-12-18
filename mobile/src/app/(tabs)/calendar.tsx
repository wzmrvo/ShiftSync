import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { paydaysBetween, type PayPeriod } from '@/core/cutoffs';
import { holidayPayLabel } from '@/core/duty';
import {
  WEEKDAY_LABELS,
  dayOfWeek,
  daysInMonth,
  formatDate,
  formatHours,
  formatMonth,
  formatTime12,
  makeDate,
  shiftDurationMinutes,
  todayLocal,
} from '@/core/time';
import { getDb } from '@/db/client';
import { deleteEvent, listEvents, type CustomEvent } from '@/db/repos/events';
import { holidayTypeLabel, listHolidays, type Holiday } from '@/db/repos/holidays';
import {
  deleteShift,
  departmentLabel,
  listShifts,
  listTemplates,
  type Shift,
  type ShiftTemplate,
} from '@/db/repos/shifts';
import { listAssignmentsInRange, type StationAssignment } from '@/db/repos/stations';
import { rescheduleReminders } from '@/services/notifications';
import { useAppStore } from '@/store/useAppStore';
import {
  Badge,
  Button,
  Card,
  Divider,
  Screen,
  confirmAction,
} from '@/ui/components';
import { useAppTheme } from '@/ui/theme';

export default function CalendarHomeScreen() {
  const { colors } = useAppTheme();
  const profile = useAppStore((s) => s.activeProfile);
  const dataVersion = useAppStore((s) => s.dataVersion);
  const bumpData = useAppStore((s) => s.bumpData);

  const today = todayLocal();
  const [cursor, setCursor] = useState(() => {
    const [y, m] = today.split('-').map(Number);
    return { year: y, month: m };
  });
  const [selectedDate, setSelectedDate] = useState(today);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [shifts, setShifts] = useState<Shift[]>([]);
  const [templates, setTemplates] = useState<ShiftTemplate[]>([]);
  const [events, setEvents] = useState<CustomEvent[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [assignments, setAssignments] = useState<StationAssignment[]>([]);

  const monthStart = makeDate(cursor.year, cursor.month, 1);
  const monthEnd = makeDate(cursor.year, cursor.month, daysInMonth(cursor.year, cursor.month));

  useEffect(() => {
    let active = true;
    (async () => {
      if (!profile) return;
      try {
        const db = await getDb();
        const [s, t, ev, hol, asg] = await Promise.all([
          listShifts(db, profile.id, monthStart, monthEnd),
          listTemplates(db, profile.id),
          listEvents(db, profile.id, monthStart, monthEnd),
          listHolidays(db, monthStart, monthEnd),
          listAssignmentsInRange(db, profile.id, monthStart, monthEnd),
        ]);
        if (!active) return;
        setShifts(s);
        setTemplates(t);
        setEvents(ev);
        setHolidays(hol);
        setAssignments(asg);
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
  }, [profile, monthStart, monthEnd, dataVersion, reloadKey]);

  const paydays = useMemo(() => {
    const map = new Map<string, PayPeriod>();
    for (const p of paydaysBetween(monthStart, monthEnd)) {
      map.set(p.date, p.period);
    }
    return map;
  }, [monthStart, monthEnd]);

  const monthStats = useMemo(() => {
    const days = new Set(shifts.map((s) => s.workDate)).size;
    const mins = shifts.reduce(
      (acc, s) => acc + shiftDurationMinutes(s.startMin, s.endMin) + s.otMinutes,
      0,
    );
    return { days, mins };
  }, [shifts]);

  const cells = useMemo(() => {
    const firstDow = dayOfWeek(monthStart);
    const totalDays = daysInMonth(cursor.year, cursor.month);
    const out: (string | null)[] = [];
    for (let i = 0; i < firstDow; i++) out.push(null);
    for (let d = 1; d <= totalDays; d++) out.push(makeDate(cursor.year, cursor.month, d));
    while (out.length % 7 !== 0) out.push(null);
    return out;
  }, [cursor, monthStart]);

  const stepMonth = (delta: number) => {
    let m = cursor.month + delta;
    let y = cursor.year;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setCursor({ year: y, month: m });
    setSelectedDate(makeDate(y, m, 1));
  };

  const jumpToday = () => {
    const [y, m] = today.split('-').map(Number);
    setCursor({ year: y, month: m });
    setSelectedDate(today);
  };

  const dayShifts = shifts.filter((s) => s.workDate === selectedDate);
  const dayEvents = events.filter((e) => e.date === selectedDate);
  const dayHolidays = holidays.filter((h) => h.date === selectedDate);
  const dayPayday = paydays.get(selectedDate);
  const isCurrentMonth =
    cursor.year === Number(today.slice(0, 4)) && cursor.month === Number(today.slice(5, 7));

  const handleDeleteShift = (s: Shift) => {
    if (!profile) return;
    confirmAction(
      'Remove Duty Day',
      `Remove ${s.name} on ${formatDate(s.workDate)}?`,
      async () => {
        const db = await getDb();
        await deleteShift(db, profile.id, s.id);
        void rescheduleReminders(db, profile.id);
        bumpData();
      },
      'Remove',
    );
  };

  return (
    <Screen
      edges={['top', 'bottom']}
      loading={loading}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        setReloadKey((k) => k + 1);
      }}>
      {/* Minimal Header */}
      <View style={styles.topRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.monthTitle, { color: colors.text }]}>
            {formatMonth(cursor.year, cursor.month)}
          </Text>
          <Text style={[styles.monthSub, { color: colors.textMuted }]}>
            {monthStats.days} {monthStats.days === 1 ? 'duty day' : 'duty days'} ·{' '}
            {formatHours(monthStats.mins)}
            {profile?.name ? ` · ${profile.name}` : ''}
          </Text>
        </View>
        <View style={styles.navGroup}>
          {!isCurrentMonth ? (
            <Pressable
              onPress={jumpToday}
              style={[styles.todayBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}>
              <Text style={[styles.todayBtnText, { color: colors.text }]}>Today</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => stepMonth(-1)}
            style={[styles.iconBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <Ionicons name="chevron-back" size={18} color={colors.text} />
          </Pressable>
          <Pressable
            onPress={() => stepMonth(1)}
            style={[styles.iconBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <Ionicons name="chevron-forward" size={18} color={colors.text} />
          </Pressable>
        </View>
      </View>

      {/* Calendar Grid */}
      <Card style={{ padding: 10, gap: 4 }}>
        <View style={styles.weekRow}>
          {WEEKDAY_LABELS.map((d) => (
            <Text key={d} style={[styles.dowText, { color: colors.textMuted }]}>
              {d}
            </Text>
          ))}
        </View>
        <View style={styles.gridWrap}>
          {cells.map((date, idx) => {
            if (!date) return <View key={`empty-${idx}`} style={styles.cell} />;
            const dayNum = Number(date.slice(8, 10));
            const isSelected = date === selectedDate;
            const isToday = date === today;
            const dShifts = shifts.filter((s) => s.workDate === date);
            const hasHol = holidays.some((h) => h.date === date);
            const hasPay = paydays.has(date);
            const hasEv = events.some((e) => e.date === date);

            return (
              <Pressable
                key={date}
                onPress={() => setSelectedDate(date)}
                style={[
                  styles.cell,
                  isToday && !isSelected && {
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 10,
                  },
                  isSelected && {
                    backgroundColor: colors.primary,
                    borderRadius: 10,
                  },
                ]}>
                <Text
                  style={[
                    styles.cellNum,
                    {
                      color: isSelected
                        ? colors.primaryText
                        : hasHol
                          ? colors.danger
                          : colors.text,
                      fontWeight: isSelected || isToday ? '800' : '600',
                    },
                  ]}>
                  {dayNum}
                </Text>
                <View style={styles.dotsRow}>
                  {dShifts.slice(0, 2).map((s) => (
                    <View
                      key={s.id}
                      style={[
                        styles.dot,
                        { backgroundColor: isSelected ? colors.primaryText : s.color },
                      ]}
                    />
                  ))}
                  {hasHol ? (
                    <View
                      style={[
                        styles.dot,
                        { backgroundColor: isSelected ? '#FCA5A5' : colors.danger },
                      ]}
                    />
                  ) : null}
                  {hasPay ? (
                    <View
                      style={[
                        styles.dot,
                        { backgroundColor: isSelected ? '#86EFAC' : colors.success },
                      ]}
                    />
                  ) : null}
                  {hasEv ? (
                    <View
                      style={[
                        styles.dot,
                        { backgroundColor: isSelected ? '#FDE68A' : colors.accent },
                      ]}
                    />
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.legendRow}>
          <LegendDot color={colors.text} label="Duty" />
          <LegendDot color={colors.danger} label="Holiday" />
          <LegendDot color={colors.success} label="Payday" />
          <LegendDot color={colors.accent} label="Event" />
        </View>
      </Card>

      {/* Selected Date Header */}
      <View style={styles.selectedHeader}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[styles.selectedTitle, { color: colors.text }]}>
            {formatDate(selectedDate)}
          </Text>
          {dayHolidays.length > 0 || dayPayday ? (
            <View style={styles.badgesRow}>
              {dayHolidays.map((h) => (
                <Badge
                  key={`${h.date}-${h.name}`}
                  label={`${h.name} · ${holidayTypeLabel(h.type)}`}
                  tone="danger"
                />
              ))}
              {dayPayday ? (
                <Badge label={`Payday (${dayPayday.label})`} tone="success" />
              ) : null}
            </View>
          ) : null}
        </View>
        <Pressable
          onPress={() =>
            router.push({ pathname: '/event-editor', params: { date: selectedDate } })
          }
          hitSlop={8}>
          <Text style={[styles.eventLink, { color: colors.textMuted }]}>+ Event</Text>
        </Pressable>
      </View>

      {/* Logged Duty Days on Selected Date */}
      {dayShifts.map((s) => {
        const sAssigns = assignments.filter((a) => a.shiftId === s.id);
        const baseMins = shiftDurationMinutes(s.startMin, s.endMin);
        return (
          <Card
            key={s.id}
            onPress={() => router.push({ pathname: '/shift-editor', params: { id: s.id } })}>
            <View style={styles.dutyRow}>
              <View style={[styles.colorBar, { backgroundColor: s.color }]} />
              <View style={{ flex: 1, gap: 3 }}>
                <View style={styles.badgesRow}>
                  <Text style={[styles.dutyName, { color: colors.text }]}>{s.name}</Text>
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
                <Text style={[styles.dutyMeta, { color: colors.textMuted }]}>
                  {formatTime12(s.startMin)} – {formatTime12(s.endMin)} · {formatHours(baseMins)}
                  {s.otMinutes > 0 ? ` + ${formatHours(s.otMinutes)} OT` : ''}
                </Text>
                {sAssigns.length > 0 ? (
                  <Text style={[styles.stationText, { color: colors.text }]}>
                    {sAssigns
                      .map((a) =>
                        a.startTime
                          ? `${a.stationName} (${a.startTime}–${a.endTime ?? ''})`
                          : a.stationName,
                      )
                      .join(' · ')}
                  </Text>
                ) : null}
                {s.notes ? (
                  <Text style={[styles.dutyMeta, { color: colors.textMuted }]}>{s.notes}</Text>
                ) : null}
              </View>
              <Pressable onPress={() => handleDeleteShift(s)} hitSlop={10}>
                <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
              </Pressable>
            </View>
          </Card>
        );
      })}

      {/* 1-Tap Quick Log Duty Row */}
      <Card>
        <Text style={[styles.quickLabel, { color: colors.textMuted }]}>
          {dayShifts.length === 0 ? 'LOG DUTY FOR THIS DAY' : 'ADD ANOTHER SHIFT'}
        </Text>
        <View style={styles.presetGrid}>
          {templates.map((t) => (
            <Pressable
              key={t.id}
              onPress={() =>
                router.push({
                  pathname: '/shift-editor',
                  params: { date: selectedDate, presetId: t.id },
                })
              }
              style={({ pressed }) => [
                styles.presetBtn,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                pressed && { opacity: 0.75 },
              ]}>
              <View style={[styles.presetDot, { backgroundColor: t.color }]} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.presetName, { color: colors.text }]} numberOfLines={1}>
                  {t.name}
                </Text>
                <Text style={[styles.presetTime, { color: colors.textMuted }]}>
                  {formatTime12(t.startMin)}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
        <Button
          title="Custom Time"
          variant="secondary"
          size="sm"
          icon="add"
          onPress={() =>
            router.push({ pathname: '/shift-editor', params: { date: selectedDate } })
          }
        />
      </Card>

      {/* Custom Events */}
      {dayEvents.length > 0 ? (
        <Card>
          <Text style={[styles.quickLabel, { color: colors.textMuted }]}>EVENTS</Text>
          {dayEvents.map((ev, i) => (
            <React.Fragment key={ev.id}>
              {i > 0 ? <Divider /> : null}
              <View style={styles.eventRow}>
                <View style={[styles.presetDot, { backgroundColor: ev.color }]} />
                <Pressable
                  style={{ flex: 1 }}
                  onPress={() =>
                    router.push({ pathname: '/event-editor', params: { id: ev.id } })
                  }>
                  <Text style={[styles.dutyName, { color: colors.text }]}>{ev.title}</Text>
                  {ev.notes ? (
                    <Text style={[styles.dutyMeta, { color: colors.textMuted }]}>{ev.notes}</Text>
                  ) : null}
                </Pressable>
                <Pressable
                  onPress={() =>
                    confirmAction('Delete Event', `Delete "${ev.title}"?`, async () => {
                      if (!profile) return;
                      const db = await getDb();
                      await deleteEvent(db, profile.id, ev.id);
                      bumpData();
                    })
                  }
                  hitSlop={8}>
                  <Ionicons name="trash-outline" size={17} color={colors.textMuted} />
                </Pressable>
              </View>
            </React.Fragment>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[styles.legendText, { color: colors.textMuted }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  monthTitle: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  monthSub: { fontSize: 13, marginTop: 1, fontVariant: ['tabular-nums'] },
  navGroup: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayBtn: {
    paddingHorizontal: 10,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayBtnText: { fontSize: 12, fontWeight: '700' },
  weekRow: { flexDirection: 'row' },
  dowText: {
    width: '14.285%',
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    paddingVertical: 4,
  },
  gridWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: {
    width: '14.285%',
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  cellNum: { fontSize: 14, fontVariant: ['tabular-nums'] },
  dotsRow: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 6 },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    paddingTop: 4,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendText: { fontSize: 11, fontWeight: '600' },
  selectedHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 2,
  },
  selectedTitle: { fontSize: 17, fontWeight: '800' },
  eventLink: { fontSize: 13, fontWeight: '700', paddingTop: 2 },
  badgesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  dutyRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  colorBar: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  dutyName: { fontSize: 15, fontWeight: '700' },
  dutyMeta: { fontSize: 13, fontVariant: ['tabular-nums'] },
  stationText: { fontSize: 13, fontWeight: '600', marginTop: 2 },
  quickLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetBtn: {
    width: '48%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  presetDot: { width: 8, height: 8, borderRadius: 4 },
  presetName: { fontSize: 13, fontWeight: '700' },
  presetTime: { fontSize: 11 },
  eventRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
});
