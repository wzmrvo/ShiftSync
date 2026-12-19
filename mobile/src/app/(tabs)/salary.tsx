import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { nextPeriod, periodForDate, previousPeriod, type PayPeriod } from '@/core/cutoffs';
import { holidayPayLabel } from '@/core/duty';
import { centavosToInput, formatPeso, parsePesoInput } from '@/core/money';
import { scheduleLabel, type PayrollResult } from '@/core/payroll';
import { formatDate, formatHours, formatMonth, todayLocal } from '@/core/time';
import { getDb } from '@/db/client';
import {
  clearStatutoryOverride,
  createAdjustment,
  deleteAdjustment,
  finalizePayslip,
  getStatutoryOverride,
  loadMonthlySummary,
  loadPayrollForPeriod,
  saveStatutoryOverride,
  type MonthlySummaryResult,
} from '@/db/repos/payroll';
import { buildMonthlySummaryHtml, exportPayslipPdf, printPayslip } from '@/services/payslipPdf';
import { useAppStore } from '@/store/useAppStore';
import {
  Badge,
  Button,
  Card,
  Divider,
  EmptyState,
  Input,
  MetricTile,
  Screen,
  SectionHeader,
  SegmentedControl,
  confirmAction,
  showAlert,
} from '@/ui/components';
import { useAppTheme } from '@/ui/theme';

export default function SalaryScreen() {
  const { colors } = useAppTheme();
  const profile = useAppStore((s) => s.activeProfile);
  const dataVersion = useAppStore((s) => s.dataVersion);
  const bumpData = useAppStore((s) => s.bumpData);

  const [mode, setMode] = useState<'cutoff' | 'monthly'>('cutoff');
  const [period, setPeriod] = useState<PayPeriod>(() => periodForDate(todayLocal()));
  const [loading, setLoading] = useState(true);
  const [payroll, setPayroll] = useState<PayrollResult | null>(null);
  const [monthly, setMonthly] = useState<MonthlySummaryResult | null>(null);

  const [adjModal, setAdjModal] = useState<'EARNING' | 'DEDUCTION' | null>(null);
  const [adjLabel, setAdjLabel] = useState('');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjError, setAdjError] = useState<string | null>(null);

  const [statModal, setStatModal] = useState(false);
  const [sssInput, setSssInput] = useState('');
  const [phInput, setPhInput] = useState('');
  const [piInput, setPiInput] = useState('');
  const [statNote, setStatNote] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      if (!profile) return;
      try {
        const db = await getDb();
        if (mode === 'cutoff') {
          const res = await loadPayrollForPeriod(db, profile.id, period);
          if (active) setPayroll(res);
        } else {
          const res = await loadMonthlySummary(db, profile.id, period.year, period.month);
          if (active) setMonthly(res);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [profile, mode, period, dataVersion]);

  const handleAddAdjustment = async () => {
    if (!profile || !adjModal) return;
    const cents = parsePesoInput(adjAmount);
    if (!adjLabel.trim()) {
      setAdjError('Name is required.');
      return;
    }
    if (cents === null || cents < 0) {
      setAdjError('Enter a valid peso amount.');
      return;
    }
    const db = await getDb();
    await createAdjustment(db, profile.id, {
      periodKey: period.key,
      kind: adjModal,
      label: adjLabel.trim(),
      amount: cents,
    });
    setAdjModal(null);
    setAdjLabel('');
    setAdjAmount('');
    setAdjError(null);
    bumpData();
  };

  const openReconcileModal = async () => {
    if (!profile) return;
    const db = await getDb();
    const monthKey = `${period.year}-${String(period.month).padStart(2, '0')}`;
    const existing = await getStatutoryOverride(db, profile.id, monthKey);
    setSssInput(existing?.sss !== null && existing?.sss !== undefined ? centavosToInput(existing.sss) : '');
    setPhInput(
      existing?.philhealth !== null && existing?.philhealth !== undefined
        ? centavosToInput(existing.philhealth)
        : '',
    );
    setPiInput(
      existing?.pagibig !== null && existing?.pagibig !== undefined
        ? centavosToInput(existing.pagibig)
        : '',
    );
    setStatNote(existing?.note ?? '');
    setStatModal(true);
  };

  const handleSaveStatutoryOverride = async () => {
    if (!profile) return;
    const parseOpt = (s: string) => {
      if (!s.trim()) return null;
      const c = parsePesoInput(s);
      if (c === null || c < 0) throw new Error(`Invalid peso value "${s}"`);
      return c;
    };
    try {
      const sss = parseOpt(sssInput);
      const philhealth = parseOpt(phInput);
      const pagibig = parseOpt(piInput);
      const db = await getDb();
      const monthKey = `${period.year}-${String(period.month).padStart(2, '0')}`;
      if (sss === null && philhealth === null && pagibig === null) {
        await clearStatutoryOverride(db, profile.id, monthKey);
      } else {
        await saveStatutoryOverride(db, profile.id, monthKey, {
          sss,
          philhealth,
          pagibig,
          note: statNote.trim() || null,
        });
      }
      setStatModal(false);
      bumpData();
    } catch (e) {
      showAlert('Invalid Amount', (e as Error).message);
    }
  };

  const handleSavePayslip = () => {
    if (!profile || !payroll) return;
    confirmAction(
      'Save Payslip',
      `Save a copy of ${payroll.period.label} (${formatPeso(payroll.netPay)}) to your Payslips?`,
      async () => {
        const db = await getDb();
        const saved = await finalizePayslip(db, profile.id, payroll.period.key, payroll, profile);
        bumpData();
        router.push({ pathname: '/payslip/[id]', params: { id: saved.id } });
      },
      'Save Payslip',
      false,
    );
  };

  const handleExportMonthly = async (action: 'pdf' | 'print') => {
    if (!profile || !monthly) return;
    const html = buildMonthlySummaryHtml(profile, monthly);
    try {
      if (action === 'pdf') {
        await exportPayslipPdf(html, `ShiftSync ${formatMonth(monthly.year, monthly.month)}`);
      } else {
        await printPayslip(html);
      }
    } catch (e) {
      showAlert('Export Error', (e as Error).message);
    }
  };

  return (
    <Screen edges={['top', 'bottom']} loading={loading}>
      {/* Top Bar */}
      <View style={styles.topRow}>
        <Text style={[styles.screenTitle, { color: colors.text }]}>Salary</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button
            title="Saved"
            size="sm"
            variant="secondary"
            onPress={() => router.push('/payslips')}
          />
          <Button
            title="Rates"
            size="sm"
            variant="secondary"
            onPress={() => router.push('/rates')}
          />
        </View>
      </View>

      <SegmentedControl
        options={[
          { label: 'Cutoff (15 Days)', value: 'cutoff' },
          { label: 'Full Month', value: 'monthly' },
        ]}
        value={mode}
        onChange={setMode}
      />

      {/* Period Switcher */}
      <View style={[styles.periodBar, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Pressable
          onPress={() =>
            setPeriod((p) =>
              mode === 'cutoff' ? previousPeriod(p) : previousPeriod(previousPeriod(p)),
            )
          }
          style={styles.navBtn}>
          <Ionicons name="chevron-back" size={20} color={colors.text} />
        </Pressable>
        <View style={{ alignItems: 'center', flex: 1 }}>
          <Text style={[styles.periodTitle, { color: colors.text }]}>
            {mode === 'cutoff' ? period.label : formatMonth(period.year, period.month)}
          </Text>
          <Text style={[styles.periodSub, { color: colors.textMuted }]}>
            {mode === 'cutoff'
              ? `Payday ${formatDate(period.payday)}`
              : '1st–15th + 16th–End combined'}
          </Text>
        </View>
        <Pressable
          onPress={() =>
            setPeriod((p) => (mode === 'cutoff' ? nextPeriod(p) : nextPeriod(nextPeriod(p))))
          }
          style={styles.navBtn}>
          <Ionicons name="chevron-forward" size={20} color={colors.text} />
        </Pressable>
      </View>

      {mode === 'cutoff' && payroll ? (
        <>
          {payroll.warnings.length > 0 ? (
            <Card onPress={() => router.push('/rates')} style={{ borderColor: colors.accent }}>
              <View style={styles.rowBetween}>
                <Text style={[styles.warnText, { color: colors.accent }]}>
                  {payroll.warnings[0]}
                </Text>
                <Ionicons name="chevron-forward" size={16} color={colors.accent} />
              </View>
            </Card>
          ) : null}

          {/* Take-Home Hero */}
          <Card>
            <Text style={[styles.kicker, { color: colors.textMuted }]}>ESTIMATED TAKE-HOME</Text>
            <Text style={[styles.netBig, { color: colors.text }]}>{formatPeso(payroll.netPay)}</Text>
            <View style={styles.metricsRow}>
              <MetricTile label="Duty Days" value={String(payroll.totals.daysWorked)} />
              <MetricTile label="Hours" value={formatHours(payroll.totals.workedMinutes)} />
              <MetricTile
                label="Overtime"
                value={formatHours(payroll.totals.overtimeMinutes)}
                sub={
                  payroll.totals.holidayDays > 0
                    ? `${payroll.totals.holidayDays} holiday`
                    : undefined
                }
              />
            </View>
            <Button
              title="Save Payslip (PDF / Print)"
              icon="document-text-outline"
              onPress={handleSavePayslip}
            />
          </Card>

          {/* Earnings */}
          <SectionHeader
            title="Earnings"
            actionLabel="+ Add Extra"
            onAction={() => {
              setAdjError(null);
              setAdjLabel('');
              setAdjAmount('');
              setAdjModal('EARNING');
            }}
          />
          <Card>
            <PayLine
              label={`Regular (${formatHours(payroll.totals.regularMinutes)})`}
              value={formatPeso(payroll.totals.regularPay)}
            />
            {payroll.totals.holidayPremium > 0 ? (
              <PayLine
                label={`Holiday Pay (${payroll.totals.holidayDays} day${payroll.totals.holidayDays > 1 ? 's' : ''})`}
                value={formatPeso(payroll.totals.holidayPremium)}
              />
            ) : null}
            <PayLine
              label={`Overtime (${formatHours(payroll.totals.overtimeMinutes)})`}
              value={formatPeso(payroll.totals.overtimePay)}
            />
            <PayLine
              label={`Night Diff (${formatHours(payroll.totals.nightDiffMinutes)})`}
              value={formatPeso(payroll.totals.nightDiffPay)}
            />
            {payroll.otherEarnings.map((e) => (
              <View key={e.id} style={styles.rowBetween}>
                <Text style={[styles.lineLabel, { color: colors.text }]}>{e.label}</Text>
                <View style={styles.rowRight}>
                  <Text style={[styles.lineVal, { color: colors.text }]}>
                    {formatPeso(e.amount)}
                  </Text>
                  <Pressable
                    onPress={async () => {
                      if (!profile) return;
                      const db = await getDb();
                      await deleteAdjustment(db, profile.id, e.id);
                      bumpData();
                    }}
                    hitSlop={8}>
                    <Ionicons name="close" size={16} color={colors.textMuted} />
                  </Pressable>
                </View>
              </View>
            ))}
            <Divider />
            <PayLine label="Gross Pay" value={formatPeso(payroll.grossPay)} bold />
          </Card>

          {/* Deductions */}
          <SectionHeader
            title="Deductions"
            actionLabel="+ Add Deduction"
            onAction={() => {
              setAdjError(null);
              setAdjLabel('');
              setAdjAmount('');
              setAdjModal('DEDUCTION');
            }}
          />
          <Card>
            <View style={styles.rowBetween}>
              <Text style={[styles.subTitle, { color: colors.textMuted }]}>
                SSS / PhilHealth / Pag-IBIG
              </Text>
              <Pressable onPress={openReconcileModal} hitSlop={8}>
                <Text style={[styles.link, { color: colors.text }]}>Adjust</Text>
              </Pressable>
            </View>
            {payroll.statutory.length === 0 ? (
              <Text style={[styles.muted, { color: colors.textMuted }]}>
                No monthly salary basis set yet.
              </Text>
            ) : (
              payroll.statutory.map((s) => (
                <View key={s.key} style={{ gap: 2 }}>
                  <View style={styles.rowBetween}>
                    <View style={styles.labelWrap}>
                      <Text
                        style={[
                          styles.statLabel,
                          { color: s.cutoffAmount > 0 ? colors.text : colors.textMuted },
                        ]}>
                        {s.label}
                      </Text>
                      {s.overridden ? <Badge label="Adjusted" tone="warning" /> : null}
                    </View>
                    <Text
                      style={[
                        styles.lineVal,
                        { color: s.cutoffAmount > 0 ? colors.text : colors.textMuted },
                      ]}>
                      {formatPeso(s.cutoffAmount)}
                    </Text>
                  </View>
                  <Text style={[styles.tiny, { color: colors.textMuted }]}>
                    {s.cutoffAmount > 0
                      ? `${formatPeso(s.monthlyApplied)}/mo · ${scheduleLabel(s.schedule)} · ${s.basis}`
                      : `Taken on ${scheduleLabel(s.schedule)} (${formatPeso(s.monthlyApplied)}/mo)`}
                  </Text>
                </View>
              ))
            )}
            {payroll.otherDeductions.length > 0 ? <Divider /> : null}
            {payroll.otherDeductions.map((d) => (
              <View key={d.id} style={styles.rowBetween}>
                <Text style={[styles.lineLabel, { color: colors.text }]}>{d.label}</Text>
                <View style={styles.rowRight}>
                  <Text style={[styles.lineVal, { color: colors.text }]}>
                    {formatPeso(d.amount)}
                  </Text>
                  <Pressable
                    onPress={async () => {
                      if (!profile) return;
                      const db = await getDb();
                      await deleteAdjustment(db, profile.id, d.id);
                      bumpData();
                    }}
                    hitSlop={8}>
                    <Ionicons name="close" size={16} color={colors.textMuted} />
                  </Pressable>
                </View>
              </View>
            ))}
            <Divider />
            <PayLine label="Total Deductions" value={formatPeso(payroll.totalDeductions)} bold />
          </Card>

          {/* Daily Duties */}
          <SectionHeader title={`Duty Days (${payroll.days.length})`} />
          {payroll.days.length === 0 ? (
            <EmptyState
              icon="calendar-outline"
              title="No duty days in this cutoff"
              message="Tap a date on the Calendar tab to log a shift."
              actionLabel="Go to Calendar"
              onAction={() => router.push('/(tabs)/calendar')}
            />
          ) : (
            <View style={{ gap: 8 }}>
              {payroll.days.map((d) => (
                <Card
                  key={d.dutyId}
                  onPress={() =>
                    router.push({ pathname: '/shift-editor', params: { id: d.dutyId } })
                  }>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={styles.badgesRow}>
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
                      <Text style={[styles.tiny, { color: colors.textMuted }]}>
                        {formatHours(d.regularMinutes)} reg
                        {d.overtimeMinutes > 0 ? ` + ${formatHours(d.overtimeMinutes)} OT` : ''}
                        {d.nightDiffMinutes > 0 ? ` · ${formatHours(d.nightDiffMinutes)} ND` : ''}
                        {d.stations.length > 0
                          ? ` · ${d.stations.map((s) => s.name).join(', ')}`
                          : ''}
                      </Text>
                    </View>
                    <Text style={[styles.dayTotal, { color: colors.text }]}>
                      {formatPeso(d.totalPay)}
                    </Text>
                  </View>
                </Card>
              ))}
            </View>
          )}
        </>
      ) : null}

      {/* Monthly Summary Mode */}
      {mode === 'monthly' && monthly ? (
        <>
          <Card>
            <Text style={[styles.kicker, { color: colors.textMuted }]}>MONTHLY TAKE-HOME</Text>
            <Text style={[styles.netBig, { color: colors.text }]}>{formatPeso(monthly.netPay)}</Text>
            <View style={styles.metricsRow}>
              <MetricTile label="1st–15th" value={formatPeso(monthly.periodA.netPay)} />
              <MetricTile label="16th–End" value={formatPeso(monthly.periodB.netPay)} />
              <MetricTile label="Days" value={String(monthly.daysWorked)} />
            </View>
            <View style={styles.btnRow}>
              <Button
                title="Export PDF"
                icon="share-outline"
                onPress={() => void handleExportMonthly('pdf')}
                style={{ flex: 1 }}
              />
              <Button
                title="Print"
                variant="secondary"
                icon="print-outline"
                onPress={() => void handleExportMonthly('print')}
                style={{ flex: 1 }}
              />
            </View>
          </Card>

          <SectionHeader title="Monthly Earnings" />
          <Card>
            <PayLine label={`Regular (${formatHours(monthly.regularMinutes)})`} value={formatPeso(monthly.regularPay)} />
            {monthly.holidayPremium > 0 ? (
              <PayLine label="Holiday Pay" value={formatPeso(monthly.holidayPremium)} />
            ) : null}
            <PayLine label="Overtime Pay" value={formatPeso(monthly.overtimePay)} />
            <PayLine label="Night Diff Pay" value={formatPeso(monthly.nightDiffPay)} />
            <PayLine label="Extra Earnings" value={formatPeso(monthly.otherEarningsTotal)} />
            <Divider />
            <PayLine label="Monthly Gross" value={formatPeso(monthly.grossPay)} bold />
          </Card>

          <SectionHeader title="Monthly Deductions" />
          <Card>
            {monthly.statutoryLines.length === 0 ? (
              <Text style={[styles.muted, { color: colors.textMuted }]}>
                No monthly salary basis set.
              </Text>
            ) : (
              monthly.statutoryLines.map((s) => (
                <View key={s.key} style={{ gap: 2 }}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.lineLabel, { color: colors.text, fontWeight: '600' }]}>
                      {s.label}
                    </Text>
                    <Text style={[styles.lineVal, { color: colors.text }]}>
                      {formatPeso(s.monthlyTotal)}
                    </Text>
                  </View>
                  <Text style={[styles.tiny, { color: colors.textMuted }]}>
                    {formatPeso(s.firstCutoff)} (1st) + {formatPeso(s.secondCutoff)} (2nd)
                  </Text>
                </View>
              ))
            )}
            <Divider />
            <PayLine label="Other Deductions" value={formatPeso(monthly.otherDeductionsTotal)} />
            <PayLine label="Total Deductions" value={formatPeso(monthly.totalDeductions)} bold />
          </Card>
        </>
      ) : null}

      {/* Add Extra Earning / Deduction Modal */}
      <Modal
        visible={adjModal !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setAdjModal(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {adjModal === 'EARNING' ? 'Add Extra Earning' : 'Add Deduction'}
            </Text>
            <Input
              label="Label"
              value={adjLabel}
              onChangeText={setAdjLabel}
              placeholder={adjModal === 'EARNING' ? 'e.g. Meal allowance, Bonus' : 'e.g. Cash advance'}
            />
            <Input
              label="Amount (₱)"
              value={adjAmount}
              onChangeText={setAdjAmount}
              keyboardType="decimal-pad"
              placeholder="0.00"
              error={adjError}
            />
            <View style={styles.btnRow}>
              <Button
                title="Cancel"
                variant="secondary"
                onPress={() => setAdjModal(null)}
                style={{ flex: 1 }}
              />
              <Button title="Save" onPress={handleAddAdjustment} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>

      {/* Adjust Monthly Statutory Modal */}
      <Modal
        visible={statModal}
        transparent
        animationType="fade"
        onRequestClose={() => setStatModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              Adjust Monthly Deductions ({formatMonth(period.year, period.month)})
            </Text>
            <Text style={[styles.muted, { color: colors.textMuted }]}>
              Enter the full monthly employee share to match your actual payslip, or leave blank to auto-calculate. Your cutoff schedule (1st–15th / 16th–End / 50/50) still applies.
            </Text>
            <Input label="SSS Monthly (₱)" value={sssInput} onChangeText={setSssInput} keyboardType="decimal-pad" placeholder="Auto" />
            <Input label="PhilHealth Monthly (₱)" value={phInput} onChangeText={setPhInput} keyboardType="decimal-pad" placeholder="Auto" />
            <Input label="Pag-IBIG Monthly (₱)" value={piInput} onChangeText={setPiInput} keyboardType="decimal-pad" placeholder="Auto" />
            <Input label="Note (Optional)" value={statNote} onChangeText={setStatNote} placeholder="Optional note" />
            <View style={styles.btnRow}>
              <Button title="Cancel" variant="secondary" onPress={() => setStatModal(false)} style={{ flex: 1 }} />
              <Button title="Save" onPress={handleSaveStatutoryOverride} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function PayLine({ label, value, bold = false }: { label: string; value: string; bold?: boolean }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.rowBetween}>
      <Text style={[styles.lineLabel, { color: colors.text, fontWeight: bold ? '700' : '500' }]}>
        {label}
      </Text>
      <Text style={[styles.lineVal, { color: colors.text, fontWeight: bold ? '800' : '600' }]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  screenTitle: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  periodBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  navBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  periodTitle: { fontSize: 15, fontWeight: '800' },
  periodSub: { fontSize: 12, marginTop: 1 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
  badgesRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  labelWrap: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0, flexWrap: 'wrap' },
  statLabel: { fontSize: 14, fontWeight: '500', flexShrink: 1 },
  warnText: { fontSize: 13, fontWeight: '700', flex: 1 },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  netBig: { fontSize: 32, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -0.5 },
  metricsRow: { flexDirection: 'row', gap: 8 },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  lineLabel: { fontSize: 14, flex: 1, minWidth: 0 },
  lineVal: { fontSize: 14, fontVariant: ['tabular-nums'], flexShrink: 0 },
  subTitle: { fontSize: 12, fontWeight: '700' },
  link: { fontSize: 13, fontWeight: '700' },
  muted: { fontSize: 13 },
  tiny: { fontSize: 12 },
  dayTitle: { fontSize: 14, fontWeight: '700' },
  dayTotal: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    gap: 10,
  },
  modalTitle: { fontSize: 17, fontWeight: '700' },
});
