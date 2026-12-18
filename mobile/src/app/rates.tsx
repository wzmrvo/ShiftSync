import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { centavosToInput, formatPeso, parsePesoInput } from '@/core/money';
import {
  DEFAULT_STATUTORY_SCHEDULES,
  allocateStatutory,
  scheduleLabel,
  type DeductionSchedule,
} from '@/core/payroll';
import {
  PAGIBIG_SCHEDULES,
  PHILHEALTH_SCHEDULES,
  SSS_SCHEDULES,
  computeMonthlyStatutory,
} from '@/core/statutory';
import { todayLocal } from '@/core/time';
import { getDb } from '@/db/client';
import {
  deleteRate,
  deleteStatutorySetting,
  listRates,
  listStatutorySettings,
  upsertRate,
  upsertStatutorySetting,
  type PayRateRow,
  type StatutorySettingRow,
} from '@/db/repos/payroll';
import { useAppStore } from '@/store/useAppStore';
import {
  Badge,
  Button,
  Card,
  DateField,
  Divider,
  EmptyState,
  Input,
  Screen,
  SectionHeader,
  SegmentedControl,
  confirmAction,
} from '@/ui/components';
import { useAppTheme } from '@/ui/theme';

const SCHEDULE_OPTIONS: { label: string; value: DeductionSchedule }[] = [
  { label: '1st–15th', value: 'FIRST' },
  { label: '16th–End', value: 'SECOND' },
  { label: '50/50', value: 'SPLIT' },
];

export default function RatesScreen() {
  const { colors } = useAppTheme();
  const profile = useAppStore((s) => s.activeProfile);
  const dataVersion = useAppStore((s) => s.dataVersion);
  const bumpData = useAppStore((s) => s.bumpData);

  const [loading, setLoading] = useState(true);
  const [rates, setRates] = useState<PayRateRow[]>([]);
  const [statSettings, setStatSettings] = useState<StatutorySettingRow[]>([]);
  const [showRef, setShowRef] = useState(false);

  // Rate modal
  const [rateModal, setRateModal] = useState(false);
  const [rateDate, setRateDate] = useState(todayLocal());
  const [regInput, setRegInput] = useState('80.00');
  const [otInput, setOtInput] = useState('100.00');
  const [ndInput, setNdInput] = useState('8.00');

  // Statutory modal
  const [statModal, setStatModal] = useState(false);
  const [statDate, setStatDate] = useState(todayLocal().slice(0, 8) + '01');
  const [basisInput, setBasisInput] = useState('15000.00');
  const [sssOn, setSssOn] = useState(true);
  const [phOn, setPhOn] = useState(true);
  const [piOn, setPiOn] = useState(true);
  const [sssSchedule, setSssSchedule] = useState<DeductionSchedule>(DEFAULT_STATUTORY_SCHEDULES.sss);
  const [phSchedule, setPhSchedule] = useState<DeductionSchedule>(
    DEFAULT_STATUTORY_SCHEDULES.philhealth,
  );
  const [piSchedule, setPiSchedule] = useState<DeductionSchedule>(
    DEFAULT_STATUTORY_SCHEDULES.pagibig,
  );

  useEffect(() => {
    let active = true;
    (async () => {
      if (!profile) return;
      try {
        const db = await getDb();
        const [r, s] = await Promise.all([
          listRates(db, profile.id),
          listStatutorySettings(db, profile.id),
        ]);
        if (!active) return;
        setRates(r);
        setStatSettings(s);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [profile, dataVersion]);

  const openRateModal = (existing?: PayRateRow) => {
    if (existing) {
      setRateDate(existing.effectiveFrom);
      setRegInput(centavosToInput(existing.regularRate));
      setOtInput(centavosToInput(existing.overtimeRate));
      setNdInput(centavosToInput(existing.nightDiffRate));
    } else {
      setRateDate(todayLocal());
      setRegInput(rates[0] ? centavosToInput(rates[0].regularRate) : '');
      setOtInput(rates[0] ? centavosToInput(rates[0].overtimeRate) : '');
      setNdInput(rates[0] ? centavosToInput(rates[0].nightDiffRate) : '0.00');
    }
    setRateModal(true);
  };

  const handleSaveRate = async () => {
    if (!profile) return;
    const reg = parsePesoInput(regInput);
    const ot = parsePesoInput(otInput);
    const nd = parsePesoInput(ndInput || '0');
    if (reg === null || reg < 0 || ot === null || ot < 0 || nd === null || nd < 0) {
      Alert.alert('Invalid Rate', 'Enter valid non-negative peso hourly rates.');
      return;
    }
    try {
      const db = await getDb();
      await upsertRate(db, profile.id, {
        effectiveFrom: rateDate,
        regularRate: reg,
        overtimeRate: ot,
        nightDiffRate: nd,
      });
      setRateModal(false);
      bumpData();
    } catch (e) {
      Alert.alert('Error', (e as Error).message);
    }
  };

  const openStatModal = (existing?: StatutorySettingRow) => {
    if (existing) {
      setStatDate(existing.effectiveFrom);
      setBasisInput(centavosToInput(existing.monthlyBasis));
      setSssOn(existing.sssEnabled);
      setPhOn(existing.philhealthEnabled);
      setPiOn(existing.pagibigEnabled);
      setSssSchedule(existing.sssSchedule);
      setPhSchedule(existing.philhealthSchedule);
      setPiSchedule(existing.pagibigSchedule);
    } else {
      setStatDate(todayLocal().slice(0, 8) + '01');
      setBasisInput(statSettings[0] ? centavosToInput(statSettings[0].monthlyBasis) : '');
      setSssOn(true);
      setPhOn(true);
      setPiOn(true);
      setSssSchedule(DEFAULT_STATUTORY_SCHEDULES.sss);
      setPhSchedule(DEFAULT_STATUTORY_SCHEDULES.philhealth);
      setPiSchedule(DEFAULT_STATUTORY_SCHEDULES.pagibig);
    }
    setStatModal(true);
  };

  const handleSaveStat = async () => {
    if (!profile) return;
    const basis = parsePesoInput(basisInput);
    if (basis === null || basis < 0) {
      Alert.alert('Invalid Basis', 'Enter a valid monthly salary basis in pesos.');
      return;
    }
    try {
      const db = await getDb();
      await upsertStatutorySetting(db, profile.id, {
        effectiveFrom: statDate,
        monthlyBasis: basis,
        sssEnabled: sssOn,
        philhealthEnabled: phOn,
        pagibigEnabled: piOn,
        sssSchedule,
        philhealthSchedule: phSchedule,
        pagibigSchedule: piSchedule,
      });
      setStatModal(false);
      bumpData();
    } catch (e) {
      Alert.alert('Error', (e as Error).message);
    }
  };

  const previewStat = useMemo(() => {
    const cents = parsePesoInput(basisInput);
    if (cents === null || cents <= 0) return null;
    const firstDay = statDate.slice(0, 8) + '01';
    const res = computeMonthlyStatutory(firstDay, cents / 100, {
      sss: sssOn,
      philhealth: phOn,
      pagibig: piOn,
    });
    const sssA = res.sss ? allocateStatutory(res.sss.amount, sssSchedule, 'A') : 0;
    const sssB = res.sss ? allocateStatutory(res.sss.amount, sssSchedule, 'B') : 0;
    const phA = res.philhealth ? allocateStatutory(res.philhealth.amount, phSchedule, 'A') : 0;
    const phB = res.philhealth ? allocateStatutory(res.philhealth.amount, phSchedule, 'B') : 0;
    const piA = res.pagibig ? allocateStatutory(res.pagibig.amount, piSchedule, 'A') : 0;
    const piB = res.pagibig ? allocateStatutory(res.pagibig.amount, piSchedule, 'B') : 0;
    return {
      res,
      firstTotal: sssA + phA + piA,
      secondTotal: sssB + phB + piB,
    };
  }, [basisInput, statDate, sssOn, phOn, piOn, sssSchedule, phSchedule, piSchedule]);

  return (
    <Screen loading={loading}>
      <SectionHeader
        title="Hourly Pay Rates"
        actionLabel="+ Add / Update"
        onAction={() => openRateModal()}
      />
      <Text style={[styles.muted, { color: colors.textMuted }]}>
        Overtime uses your exact configured OT hourly rate (no forced multiplier). Historical effective dates are preserved.
      </Text>

      {rates.length === 0 ? (
        <EmptyState
          icon="cash-outline"
          title="No pay rates configured"
          message="Add your regular, overtime, and night differential hourly rates to calculate salary."
          actionLabel="Add Pay Rate"
          onAction={() => openRateModal()}
        />
      ) : (
        <View style={{ gap: 10 }}>
          {rates.map((r, idx) => (
            <Card key={r.id}>
              <View style={styles.rowBetween}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={[styles.title, { color: colors.text }]}>
                    Effective {r.effectiveFrom}
                  </Text>
                  {idx === 0 ? <Badge label="Latest" tone="primary" /> : null}
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button title="Edit" size="sm" variant="secondary" onPress={() => openRateModal(r)} />
                  <Button
                    title="Delete"
                    size="sm"
                    variant="ghost"
                    onPress={() =>
                      confirmAction('Delete Pay Rate', `Remove rate effective ${r.effectiveFrom}?`, async () => {
                        if (!profile) return;
                        const db = await getDb();
                        await deleteRate(db, profile.id, r.id);
                        bumpData();
                      })
                    }
                  />
                </View>
              </View>
              <Text style={[styles.muted, { color: colors.text }]}>
                Regular: {formatPeso(r.regularRate)}/hr · OT: {formatPeso(r.overtimeRate)}/hr · ND: +{formatPeso(r.nightDiffRate)}/hr
              </Text>
            </Card>
          ))}
        </View>
      )}

      <SectionHeader
        title="Statutory Deductions & Cutoff Schedule"
        actionLabel="+ Add / Update"
        onAction={() => openStatModal()}
      />
      <Text style={[styles.muted, { color: colors.textMuted }]}>
        Choose which cutoff takes SSS, PhilHealth, and Pag-IBIG (default: SSS on 1st–15th; PhilHealth + Pag-IBIG on 16th–End).
      </Text>

      {statSettings.length === 0 ? (
        <EmptyState
          icon="shield-checkmark-outline"
          title="No monthly contribution basis"
          message="Set your monthly salary basis to automatically compute SSS, PhilHealth, and Pag-IBIG."
          actionLabel="Set Basis"
          onAction={() => openStatModal()}
        />
      ) : (
        <View style={{ gap: 10 }}>
          {statSettings.map((s) => {
            const calc = computeMonthlyStatutory(s.effectiveFrom.slice(0, 8) + '01', s.monthlyBasis / 100, {
              sss: s.sssEnabled,
              philhealth: s.philhealthEnabled,
              pagibig: s.pagibigEnabled,
            });
            const firstTotal =
              (calc.sss ? allocateStatutory(calc.sss.amount, s.sssSchedule, 'A') : 0) +
              (calc.philhealth ? allocateStatutory(calc.philhealth.amount, s.philhealthSchedule, 'A') : 0) +
              (calc.pagibig ? allocateStatutory(calc.pagibig.amount, s.pagibigSchedule, 'A') : 0);
            const secondTotal =
              (calc.sss ? allocateStatutory(calc.sss.amount, s.sssSchedule, 'B') : 0) +
              (calc.philhealth ? allocateStatutory(calc.philhealth.amount, s.philhealthSchedule, 'B') : 0) +
              (calc.pagibig ? allocateStatutory(calc.pagibig.amount, s.pagibigSchedule, 'B') : 0);

            return (
              <Card key={s.id}>
                <Text style={[styles.title, { color: colors.text }]}>
                  Basis {formatPeso(s.monthlyBasis)} (from {s.effectiveFrom})
                </Text>
                <Text style={[styles.muted, { color: colors.text }]}>
                  1st–15th: {formatPeso(firstTotal)} · 16th–End: {formatPeso(secondTotal)}
                </Text>
                <Text style={[styles.muted, { color: colors.textMuted }]}>
                  SSS {calc.sss ? `${formatPeso(calc.sss.amount)} (${scheduleLabel(s.sssSchedule)})` : 'Off'} · PhilHealth{' '}
                  {calc.philhealth
                    ? `${formatPeso(calc.philhealth.amount)} (${scheduleLabel(s.philhealthSchedule)})`
                    : 'Off'}{' '}
                  · Pag-IBIG{' '}
                  {calc.pagibig
                    ? `${formatPeso(calc.pagibig.amount)} (${scheduleLabel(s.pagibigSchedule)})`
                    : 'Off'}
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button title="Edit" size="sm" variant="secondary" onPress={() => openStatModal(s)} />
                  <Button
                    title="Delete"
                    size="sm"
                    variant="ghost"
                    onPress={() =>
                      confirmAction('Delete Statutory Setting', `Remove setting from ${s.effectiveFrom}?`, async () => {
                        if (!profile) return;
                        const db = await getDb();
                        await deleteStatutorySetting(db, profile.id, s.id);
                        bumpData();
                      })
                    }
                  />
                </View>
              </Card>
            );
          })}
        </View>
      )}

      {/* Official Schedule Reference */}
      <SectionHeader
        title="Philippine Statutory Reference"
        actionLabel={showRef ? 'Hide' : 'View'}
        onAction={() => setShowRef((v) => !v)}
      />
      {showRef ? (
        <Card>
          <Text style={[styles.refTitle, { color: colors.text }]}>SSS</Text>
          {SSS_SCHEDULES.map((s) => (
            <Text key={s.effectiveFrom} style={[styles.muted, { color: colors.textMuted }]}>
              • {s.source} (eff. {s.effectiveFrom}): Employee {(s.employeeRate * 100).toFixed(1)}% of MSC (₱{s.minMsc.toLocaleString()}–₱{s.maxMsc.toLocaleString()})
            </Text>
          ))}
          <Divider />
          <Text style={[styles.refTitle, { color: colors.text }]}>PhilHealth</Text>
          {PHILHEALTH_SCHEDULES.map((p) => (
            <Text key={p.effectiveFrom} style={[styles.muted, { color: colors.textMuted }]}>
              • {p.source} (eff. {p.effectiveFrom}): {(p.premiumRate * 100).toFixed(1)}% split 50/50 (employee 2.5%), floor ₱{p.floor.toLocaleString()}, ceiling ₱{p.ceiling.toLocaleString()}
            </Text>
          ))}
          <Divider />
          <Text style={[styles.refTitle, { color: colors.text }]}>Pag-IBIG</Text>
          {PAGIBIG_SCHEDULES.map((g) => (
            <Text key={g.effectiveFrom} style={[styles.muted, { color: colors.textMuted }]}>
              • {g.source} (eff. {g.effectiveFrom}): {(g.highRate * 100).toFixed(0)}% above ₱{g.lowThreshold.toLocaleString()} (max fund salary ₱{g.maxFundSalary.toLocaleString()})
            </Text>
          ))}
        </Card>
      ) : null}

      {/* Pay Rate Modal */}
      <Modal visible={rateModal} transparent animationType="fade" onRequestClose={() => setRateModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Configure Pay Rate</Text>
            <DateField label="Effective From" date={rateDate} onChange={setRateDate} />
            <Input
              label="Regular Hourly Rate (₱)"
              value={regInput}
              onChangeText={setRegInput}
              keyboardType="decimal-pad"
              placeholder="80.00"
            />
            <Input
              label="Overtime Hourly Rate (₱)"
              value={otInput}
              onChangeText={setOtInput}
              keyboardType="decimal-pad"
              placeholder="100.00"
            />
            <Input
              label="Night Diff Premium / hr (₱, 22:00–06:00)"
              value={ndInput}
              onChangeText={setNdInput}
              keyboardType="decimal-pad"
              placeholder="8.00"
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button title="Cancel" variant="secondary" onPress={() => setRateModal(false)} style={{ flex: 1 }} />
              <Button title="Save Rate" onPress={handleSaveRate} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>

      {/* Statutory Modal */}
      <Modal visible={statModal} transparent animationType="fade" onRequestClose={() => setStatModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border, maxHeight: '88%' }]}>
            <ScrollView contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">
              <Text style={[styles.modalTitle, { color: colors.text }]}>Statutory Contribution Basis</Text>
              <DateField label="Effective From" date={statDate} onChange={setStatDate} />
              <Input
                label="Monthly Salary Basis (₱)"
                value={basisInput}
                onChangeText={setBasisInput}
                keyboardType="decimal-pad"
                placeholder="10000.00"
              />

              <AgencyScheduleRow
                label="SSS"
                enabled={sssOn}
                onToggle={setSssOn}
                schedule={sssSchedule}
                onSchedule={setSssSchedule}
              />
              <AgencyScheduleRow
                label="PhilHealth"
                enabled={phOn}
                onToggle={setPhOn}
                schedule={phSchedule}
                onSchedule={setPhSchedule}
              />
              <AgencyScheduleRow
                label="Pag-IBIG"
                enabled={piOn}
                onToggle={setPiOn}
                schedule={piSchedule}
                onSchedule={setPiSchedule}
              />

              {previewStat ? (
                <View style={[styles.previewBox, { backgroundColor: colors.surfaceAlt }]}>
                  <Text style={[styles.muted, { color: colors.text, fontWeight: '700' }]}>
                    1st–15th: {formatPeso(previewStat.firstTotal)} · 16th–End: {formatPeso(previewStat.secondTotal)}
                  </Text>
                  {previewStat.res.sss ? (
                    <Text style={[styles.tiny, { color: colors.textMuted }]}>
                      SSS: {formatPeso(previewStat.res.sss.amount)}/mo ({scheduleLabel(sssSchedule)})
                    </Text>
                  ) : null}
                  {previewStat.res.philhealth ? (
                    <Text style={[styles.tiny, { color: colors.textMuted }]}>
                      PhilHealth: {formatPeso(previewStat.res.philhealth.amount)}/mo ({scheduleLabel(phSchedule)})
                    </Text>
                  ) : null}
                  {previewStat.res.pagibig ? (
                    <Text style={[styles.tiny, { color: colors.textMuted }]}>
                      Pag-IBIG: {formatPeso(previewStat.res.pagibig.amount)}/mo ({scheduleLabel(piSchedule)})
                    </Text>
                  ) : null}
                </View>
              ) : null}

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                <Button title="Cancel" variant="secondary" onPress={() => setStatModal(false)} style={{ flex: 1 }} />
                <Button title="Save Basis" onPress={handleSaveStat} style={{ flex: 1 }} />
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function AgencyScheduleRow({
  label,
  enabled,
  onToggle,
  schedule,
  onSchedule,
}: {
  label: string;
  enabled: boolean;
  onToggle: (v: boolean) => void;
  schedule: DeductionSchedule;
  onSchedule: (s: DeductionSchedule) => void;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={{ gap: 6 }}>
      <View style={styles.rowBetween}>
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>{label}</Text>
        <Switch value={enabled} onValueChange={onToggle} />
      </View>
      {enabled ? (
        <SegmentedControl options={SCHEDULE_OPTIONS} value={schedule} onChange={onSchedule} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 15, fontWeight: '700' },
  muted: { fontSize: 13 },
  tiny: { fontSize: 12 },
  refTitle: { fontSize: 14, fontWeight: '700', marginTop: 2 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { borderRadius: 16, borderWidth: 1, padding: 18, gap: 10 },
  modalTitle: { fontSize: 17, fontWeight: '700' },
  previewBox: { padding: 10, borderRadius: 10, gap: 3 },
});
