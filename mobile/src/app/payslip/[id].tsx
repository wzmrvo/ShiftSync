import { router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { holidayPayLabel } from '@/core/duty';
import { centavosToInput, formatPeso, parsePesoInput } from '@/core/money';
import { formatDate, formatHours, formatTime12 } from '@/core/time';
import { getDb } from '@/db/client';
import {
  deletePayslip,
  getPayslip,
  parsePayslipSnapshot,
  updatePayslipReconciliation,
  type PayslipRecord,
} from '@/db/repos/payroll';
import { buildCutoffPayslipHtml, exportPayslipPdf, printPayslip } from '@/services/payslipPdf';
import { useAppStore } from '@/store/useAppStore';
import {
  Badge,
  Button,
  Card,
  Divider,
  Input,
  MetricTile,
  Screen,
  SectionHeader,
  SegmentedControl,
  confirmAction,
} from '@/ui/components';
import { useAppTheme } from '@/ui/theme';

export default function PayslipDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useAppTheme();
  const profile = useAppStore((s) => s.activeProfile);
  const bumpData = useAppStore((s) => s.bumpData);

  const [loading, setLoading] = useState(true);
  const [record, setRecord] = useState<PayslipRecord | null>(null);
  const [tab, setTab] = useState<'summary' | 'daily'>('summary');
  const [actualInput, setActualInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!profile || !id) return;
    try {
      const db = await getDb();
      const rec = await getPayslip(db, profile.id, id);
      setRecord(rec);
      if (rec) {
        setActualInput(rec.actualReceived !== null ? centavosToInput(rec.actualReceived) : '');
        setNotesInput(rec.notes ?? '');
      }
    } finally {
      setLoading(false);
    }
  }, [profile, id]);

  useEffect(() => {
    void load();
  }, [load]);

  const snapshot = useMemo(() => (record ? parsePayslipSnapshot(record) : null), [record]);

  const handleSaveActual = async () => {
    if (!profile || !record) return;
    let actual: number | null = null;
    if (actualInput.trim() !== '') {
      actual = parsePesoInput(actualInput);
      if (actual === null || actual < 0) {
        Alert.alert('Invalid Amount', 'Enter a valid peso amount or leave blank.');
        return;
      }
    }
    setSaving(true);
    try {
      const db = await getDb();
      await updatePayslipReconciliation(db, profile.id, record.id, actual, notesInput);
      bumpData();
      await load();
      Alert.alert('Saved', 'Actual salary received saved.');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async (action: 'pdf' | 'print') => {
    if (!snapshot || !record) return;
    const html = buildCutoffPayslipHtml(snapshot, {
      version: record.version,
      status: record.status,
      actualReceived: record.actualReceived,
      notes: record.notes,
    });
    try {
      if (action === 'pdf') {
        await exportPayslipPdf(html, `ShiftSync ${snapshot.payroll.period.label}`);
      } else {
        await printPayslip(html);
      }
    } catch (e) {
      Alert.alert('Export Error', (e as Error).message);
    }
  };

  const handleDelete = () => {
    if (!profile || !record) return;
    confirmAction('Delete Payslip', 'Delete this saved payslip?', async () => {
      const db = await getDb();
      await deletePayslip(db, profile.id, record.id);
      bumpData();
      router.back();
    });
  };

  if (!loading && (!record || !snapshot)) {
    return (
      <Screen>
        <Text style={{ color: colors.text }}>Payslip not found.</Text>
      </Screen>
    );
  }

  const p = snapshot?.payroll;

  return (
    <Screen loading={loading}>
      {record && snapshot && p ? (
        <>
          <Card>
            <View style={styles.badges}>
              <Text style={[styles.title, { color: colors.text }]}>{p.period.label}</Text>
              <Badge label={`Saved #${record.version}`} tone="primary" />
            </View>
            <Text style={[styles.muted, { color: colors.textMuted }]}>
              {snapshot.profile.name}
              {snapshot.profile.company ? ` · ${snapshot.profile.company}` : ''}
              {snapshot.profile.branch ? ` (${snapshot.profile.branch})` : ''}
            </Text>
            <Text style={[styles.muted, { color: colors.textMuted }]}>
              Payday {formatDate(p.period.payday)} · Saved {record.finalizedAt.slice(0, 10)}
            </Text>

            <View style={styles.btnRow}>
              <Button
                title="Export PDF"
                icon="share-outline"
                onPress={() => void handleExport('pdf')}
                style={{ flex: 1 }}
              />
              <Button
                title="Print"
                variant="secondary"
                icon="print-outline"
                onPress={() => void handleExport('print')}
                style={{ flex: 1 }}
              />
            </View>
          </Card>

          <SegmentedControl
            options={[
              { label: 'Summary', value: 'summary' },
              { label: `Daily Breakdown (${p.days.length})`, value: 'daily' },
            ]}
            value={tab}
            onChange={setTab}
          />

          {tab === 'summary' ? (
            <>
              <Card>
                <View style={styles.metricsRow}>
                  <MetricTile label="Gross" value={formatPeso(p.grossPay)} />
                  <MetricTile label="Deductions" value={formatPeso(p.totalDeductions)} />
                  <MetricTile label="Take-Home" value={formatPeso(p.netPay)} />
                </View>
                <Divider />
                <Line label={`Regular (${formatHours(p.totals.regularMinutes)})`} value={formatPeso(p.totals.regularPay)} />
                {p.totals.holidayPremium > 0 ? (
                  <Line label={`Holiday Pay (${p.totals.holidayDays} day${p.totals.holidayDays > 1 ? 's' : ''})`} value={formatPeso(p.totals.holidayPremium)} />
                ) : null}
                <Line label={`Overtime (${formatHours(p.totals.overtimeMinutes)})`} value={formatPeso(p.totals.overtimePay)} />
                <Line label={`Night Diff (${formatHours(p.totals.nightDiffMinutes)})`} value={formatPeso(p.totals.nightDiffPay)} />
                {p.otherEarnings.map((e) => (
                  <Line key={e.id} label={e.label} value={formatPeso(e.amount)} />
                ))}
                <Divider />
                {p.statutory.map((s) => (
                  <Line key={s.key} label={`${s.label} (Cutoff)`} value={`-${formatPeso(s.cutoffAmount)}`} />
                ))}
                {p.otherDeductions.map((d) => (
                  <Line key={d.id} label={d.label} value={`-${formatPeso(d.amount)}`} />
                ))}
              </Card>

              <SectionHeader title="Compare with Actual Salary" />
              <Card>
                <Input
                  label="Actual Salary Received (₱)"
                  value={actualInput}
                  onChangeText={setActualInput}
                  keyboardType="decimal-pad"
                  placeholder="Enter amount received from employer"
                />
                {record.actualReceived !== null ? (
                  <Text style={[styles.variance, { color: colors.text }]}>
                    Difference: {record.actualReceived - p.netPay >= 0 ? '+' : ''}
                    {formatPeso(record.actualReceived - p.netPay)}
                  </Text>
                ) : null}
                <Input
                  label="Notes"
                  value={notesInput}
                  onChangeText={setNotesInput}
                  multiline
                  placeholder="Optional note"
                />
                <Button title="Save Comparison" loading={saving} onPress={handleSaveActual} />
              </Card>
            </>
          ) : (
            <View style={{ gap: 8 }}>
              {p.days.map((d) => (
                <Card key={d.dutyId}>
                  <View style={styles.rowBetween}>
                    <View style={styles.badges}>
                      <Text style={[styles.dayTitle, { color: colors.text }]}>
                        {formatDate(d.workDate)} · {d.shiftName}
                      </Text>
                      {d.holidayPay !== 'NONE' ? (
                        <Badge
                          label={holidayPayLabel(d.holidayPay)}
                          tone={d.holidayPay === 'DOUBLE_200' ? 'danger' : 'warning'}
                        />
                      ) : null}
                    </View>
                    <Text style={[styles.dayTotal, { color: colors.text }]}>
                      {formatPeso(d.totalPay)}
                    </Text>
                  </View>
                  <Text style={[styles.muted, { color: colors.textMuted }]}>
                    {formatTime12(d.startMin)}–{formatTime12(d.endMin)} · {formatHours(d.regularMinutes)} reg
                    {d.overtimeMinutes > 0 ? ` + ${formatHours(d.overtimeMinutes)} OT` : ''}
                  </Text>
                  <Text style={[styles.muted, { color: colors.textMuted }]}>
                    Reg {formatPeso(d.regularPay)}
                    {d.holidayPremium > 0 ? ` · Hol +${formatPeso(d.holidayPremium)}` : ''}
                    {d.overtimePay > 0 ? ` · OT ${formatPeso(d.overtimePay)}` : ''}
                    {d.nightDiffPay > 0 ? ` · ND ${formatPeso(d.nightDiffPay)}` : ''}
                  </Text>
                  {d.stations.length > 0 ? (
                    <Text style={[styles.tiny, { color: colors.text }]}>
                      {d.stations.map((s) => s.name).join(' · ')}
                    </Text>
                  ) : null}
                </Card>
              ))}
            </View>
          )}

          <Button title="Delete Payslip" variant="danger" onPress={handleDelete} />
        </>
      ) : null}
    </Screen>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.rowBetween}>
      <Text style={{ color: colors.text, fontSize: 14, flex: 1 }}>{label}</Text>
      <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] }}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center', flex: 1, minWidth: 0 },
  title: { fontSize: 17, fontWeight: '800' },
  muted: { fontSize: 13 },
  tiny: { fontSize: 12, fontWeight: '600' },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  metricsRow: { flexDirection: 'row', gap: 8 },
  variance: { fontSize: 14, fontWeight: '700' },
  dayTitle: { fontSize: 14, fontWeight: '700' },
  dayTotal: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'], flexShrink: 0 },
});
