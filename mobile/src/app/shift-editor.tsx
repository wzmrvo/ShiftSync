import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  defaultHolidayPayFor,
  type HolidayPayType,
} from '@/core/duty';
import {
  formatHours,
  formatTime12,
  isOvernight,
  shiftDurationMinutes,
  todayLocal,
} from '@/core/time';
import { getDb } from '@/db/client';
import { holidayTypeLabel, listHolidays, type Holiday } from '@/db/repos/holidays';
import {
  DEPARTMENTS,
  createShift,
  deleteShift,
  departmentLabel,
  getShift,
  listTemplates,
  updateShift,
  validateShift,
  type Department,
  type ShiftTemplate,
} from '@/db/repos/shifts';
import {
  listAssignmentsForShift,
  listStations,
  replaceShiftAssignments,
  type Station,
  type StationAssignmentInput,
} from '@/db/repos/stations';
import { rescheduleReminders } from '@/services/notifications';
import { useAppStore } from '@/store/useAppStore';
import { StationAssignmentEditor } from '@/ui/StationAssignmentEditor';
import {
  Badge,
  Button,
  Card,
  Chip,
  ColorPicker,
  DateField,
  Input,
  Screen,
  SegmentedControl,
  TimeField,
  confirmAction,
  showAlert,
} from '@/ui/components';
import { SHIFT_COLORS, useAppTheme } from '@/ui/theme';

const OT_PRESETS = [
  { label: 'None', mins: 0 },
  { label: '+0.5h', mins: 30 },
  { label: '+1h', mins: 60 },
  { label: '+1.5h', mins: 90 },
  { label: '+2h', mins: 120 },
];

export default function ShiftEditorScreen() {
  const { id, date, presetId } = useLocalSearchParams<{
    id?: string;
    date?: string;
    presetId?: string;
  }>();
  const { colors } = useAppTheme();
  const profile = useAppStore((s) => s.activeProfile);
  const bumpData = useAppStore((s) => s.bumpData);

  const isEdit = Boolean(id);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [templates, setTemplates] = useState<ShiftTemplate[]>([]);
  const [catalog, setCatalog] = useState<Station[]>([]);
  const [dateHolidays, setDateHolidays] = useState<Holiday[]>([]);

  const [workDate, setWorkDate] = useState(date ?? todayLocal());
  const [templateId, setTemplateId] = useState<string | null>(presetId ?? null);
  const [name, setName] = useState('Opening');
  const [startMin, setStartMin] = useState(6 * 60);
  const [endMin, setEndMin] = useState(12 * 60);
  const [otMinutes, setOtMinutes] = useState(0);
  const [customOtMode, setCustomOtMode] = useState(false);
  const [customOtHours, setCustomOtHours] = useState('');
  const [holidayPay, setHolidayPay] = useState<HolidayPayType>('NONE');
  const [color, setColor] = useState(SHIFT_COLORS[0]);
  const [department, setDepartment] = useState<Department | null>(null);
  const [notes, setNotes] = useState('');
  const [assignments, setAssignments] = useState<StationAssignmentInput[]>([]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!profile) return;
      try {
        const db = await getDb();
        const initialDate = date ?? todayLocal();
        const [tpls, stns, hols] = await Promise.all([
          listTemplates(db, profile.id),
          listStations(db, profile.id),
          listHolidays(db, initialDate, initialDate),
        ]);
        if (!active) return;
        setTemplates(tpls);
        setCatalog(stns);
        setDateHolidays(hols);

        if (id) {
          const [shift, assigns] = await Promise.all([
            getShift(db, profile.id, id),
            listAssignmentsForShift(db, profile.id, id),
          ]);
          if (shift && active) {
            const shiftHols = await listHolidays(db, shift.workDate, shift.workDate);
            if (!active) return;
            setDateHolidays(shiftHols);
            setWorkDate(shift.workDate);
            setTemplateId(shift.templateId);
            setName(shift.name);
            setStartMin(shift.startMin);
            setEndMin(shift.endMin);
            setOtMinutes(shift.otMinutes);
            const isPresetOt = OT_PRESETS.some((p) => p.mins === shift.otMinutes);
            setCustomOtMode(!isPresetOt && shift.otMinutes > 0);
            setCustomOtHours(
              !isPresetOt && shift.otMinutes > 0
                ? String(Number((shift.otMinutes / 60).toFixed(2)))
                : '',
            );
            setHolidayPay(shift.holidayPay);
            setColor(shift.color);
            setDepartment(shift.department);
            setNotes(shift.notes ?? '');
            setAssignments(
              assigns.map((a) => ({
                department: a.department,
                stationName: a.stationName,
                startTime: a.startTime,
                endTime: a.endTime,
                notes: a.notes,
              })),
            );
          }
        } else {
          // Pre-suggest Holiday Pay if the selected date is a cached PH holiday
          if (hols.length > 0) {
            const preferred =
              hols.find((h) => h.type === 'REGULAR') ??
              hols.find((h) => h.type === 'SPECIAL_NON_WORKING') ??
              hols[0];
            setHolidayPay(defaultHolidayPayFor(preferred?.type));
          }
          const picked = (presetId ? tpls.find((t) => t.id === presetId) : null) ?? tpls[0];
          if (picked) {
            setTemplateId(picked.id);
            setName(picked.name);
            setStartMin(picked.startMin);
            setEndMin(picked.endMin);
            setColor(picked.color);
            setDepartment(picked.department);
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [profile, id, date, presetId]);

  const handleDateChange = async (nextDate: string) => {
    setWorkDate(nextDate);
    const db = await getDb();
    const hols = await listHolidays(db, nextDate, nextDate);
    setDateHolidays(hols);
    if (!isEdit) {
      if (hols.length > 0) {
        const preferred =
          hols.find((h) => h.type === 'REGULAR') ??
          hols.find((h) => h.type === 'SPECIAL_NON_WORKING') ??
          hols[0];
        setHolidayPay(defaultHolidayPayFor(preferred?.type));
      } else {
        setHolidayPay('NONE');
      }
    }
  };

  const applyTemplate = (t: ShiftTemplate) => {
    setTemplateId(t.id);
    setName(t.name);
    setStartMin(t.startMin);
    setEndMin(t.endMin);
    setColor(t.color);
    setDepartment(t.department);
  };

  const handleSave = async () => {
    if (!profile || saving) return;
    let finalOt = otMinutes;
    if (customOtMode) {
      const hrs = Number(customOtHours.trim() || '0');
      if (!Number.isFinite(hrs) || hrs < 0 || hrs > 12) {
        showAlert('Invalid Overtime', 'Enter overtime hours between 0 and 12.');
        return;
      }
      finalOt = Math.round(hrs * 60);
    }

    const payload = {
      workDate,
      templateId,
      name,
      startMin,
      endMin,
      otMinutes: finalOt,
      holidayPay,
      color,
      department,
      notes,
    };
    const err = validateShift(payload);
    if (err) {
      showAlert('Check Details', err);
      return;
    }

    setSaving(true);
    try {
      const db = await getDb();
      let shiftId = id;
      if (shiftId) {
        await updateShift(db, profile.id, shiftId, payload);
      } else {
        shiftId = await createShift(db, profile.id, payload);
      }
      await replaceShiftAssignments(db, profile.id, shiftId, workDate, assignments);
      void rescheduleReminders(db, profile.id);
      bumpData();
      router.back();
    } catch (e) {
      showAlert('Save Failed', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!profile || !id) return;
    confirmAction(
      'Remove Duty Day',
      'Remove this duty day from your calendar?',
      async () => {
        const db = await getDb();
        await deleteShift(db, profile.id, id);
        void rescheduleReminders(db, profile.id);
        bumpData();
        router.back();
      },
      'Remove',
    );
  };

  const baseDuration = startMin === endMin ? 0 : shiftDurationMinutes(startMin, endMin);
  const overnight = startMin !== endMin && isOvernight(startMin, endMin);

  return (
    <Screen loading={loading}>
      {/* Holiday Pay Card — Highlighted when date is a PH Holiday, always adjustable */}
      <Card>
        {dateHolidays.length > 0 ? (
          <View style={[styles.holBanner, { backgroundColor: colors.dangerSoft }]}>
            <Text style={[styles.holTitle, { color: colors.danger }]}>
              Holiday: {dateHolidays.map((h) => `${h.name} (${holidayTypeLabel(h.type)})`).join(', ')}
            </Text>
          </View>
        ) : null}
        <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>HOLIDAY PAY RATE</Text>
        <SegmentedControl
          options={[
            { label: 'Normal', value: 'NONE' },
            { label: '+30%', value: 'SPECIAL_30' },
            { label: 'Double Pay (2×)', value: 'DOUBLE_200' },
          ]}
          value={holidayPay}
          onChange={setHolidayPay}
        />
        <Text style={[styles.hint, { color: colors.textMuted }]}>
          Applies to regular shift hours. Overtime still uses your OT hourly rate.
        </Text>
      </Card>

      {/* Preset Strip + Shift Times */}
      <Card>
        {templates.length > 0 ? (
          <>
            <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>SHIFT PRESET</Text>
            <View style={styles.chipRow}>
              {templates.map((t) => (
                <Chip
                  key={t.id}
                  label={`${t.name} · ${formatTime12(t.startMin)}`}
                  selected={
                    templateId === t.id &&
                    name === t.name &&
                    startMin === t.startMin &&
                    endMin === t.endMin
                  }
                  color={t.color}
                  onPress={() => applyTemplate(t)}
                />
              ))}
            </View>
          </>
        ) : null}

        <DateField label="Duty Date" date={workDate} onChange={(d) => void handleDateChange(d)} />
        <Input label="Shift Name" value={name} onChangeText={setName} placeholder="e.g. Opening" />

        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <TimeField label="Start" minutes={startMin} onChange={setStartMin} />
          </View>
          <View style={{ flex: 1 }}>
            <TimeField label="End" minutes={endMin} onChange={setEndMin} />
          </View>
        </View>

        <View style={styles.row}>
          <Badge
            label={baseDuration > 0 ? `Shift: ${formatHours(baseDuration)}` : 'Invalid time'}
            tone={baseDuration > 0 ? 'primary' : 'danger'}
          />
          {overnight ? <Badge label="Overnight" tone="accent" /> : null}
        </View>
      </Card>

      {/* Overtime Quick Picker */}
      <Card>
        <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>OVERTIME HOURS</Text>
        <View style={styles.chipRow}>
          {OT_PRESETS.map((p) => (
            <Chip
              key={p.mins}
              label={p.label}
              selected={!customOtMode && otMinutes === p.mins}
              onPress={() => {
                setCustomOtMode(false);
                setOtMinutes(p.mins);
              }}
            />
          ))}
          <Chip
            label="Custom"
            selected={customOtMode}
            onPress={() => {
              setCustomOtMode(true);
              if (!customOtHours && otMinutes > 0) {
                setCustomOtHours(String(Number((otMinutes / 60).toFixed(2))));
              }
            }}
          />
        </View>
        {customOtMode ? (
          <Input
            label="Overtime Hours (e.g. 2.5)"
            value={customOtHours}
            onChangeText={setCustomOtHours}
            keyboardType="decimal-pad"
            placeholder="0"
          />
        ) : null}
      </Card>

      {/* Stations Worked */}
      <Card>
        <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
          STATIONS WORKED ({assignments.length})
        </Text>
        <StationAssignmentEditor
          items={assignments}
          catalog={catalog}
          onChange={setAssignments}
        />
      </Card>

      {/* Optional Department, Color, Notes */}
      <Card>
        <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>DETAILS (OPTIONAL)</Text>
        <View style={styles.chipRow}>
          <Chip label="No Dept" selected={department === null} onPress={() => setDepartment(null)} />
          {DEPARTMENTS.map((d) => (
            <Chip
              key={d}
              label={departmentLabel(d)}
              selected={department === d}
              onPress={() => setDepartment(d)}
            />
          ))}
        </View>
        <ColorPicker colorsList={SHIFT_COLORS} selected={color} onSelect={setColor} />
        <Input
          label="Notes"
          value={notes}
          onChangeText={setNotes}
          multiline
          placeholder="Optional note for this day"
        />
      </Card>

      <Button
        title={isEdit ? 'Save Duty Day' : 'Save to Calendar'}
        loading={saving}
        onPress={handleSave}
      />

      {isEdit ? <Button title="Remove Duty Day" variant="danger" onPress={handleDelete} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  sectionLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  holBanner: { padding: 10, borderRadius: 8 },
  holTitle: { fontSize: 13, fontWeight: '700' },
  hint: { fontSize: 12 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
});
