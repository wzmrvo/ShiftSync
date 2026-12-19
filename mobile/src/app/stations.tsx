import React, { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';

import { formatDate } from '@/core/time';
import { getDb } from '@/db/client';
import { DEPARTMENTS, departmentLabel, type Department } from '@/db/repos/shifts';
import {
  deleteStation,
  listStationHistory,
  listStationUsageStats,
  listStations,
  renameStation,
  setStationArchived,
  upsertStation,
  type Station,
  type StationAssignment,
  type StationUsageSummary,
} from '@/db/repos/stations';
import { useAppStore } from '@/store/useAppStore';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  Input,
  Screen,
  SectionHeader,
  SegmentedControl,
  confirmAction,
  showAlert,
} from '@/ui/components';
import { useAppTheme } from '@/ui/theme';

export default function StationsScreen() {
  const { colors } = useAppTheme();
  const profile = useAppStore((s) => s.activeProfile);
  const dataVersion = useAppStore((s) => s.dataVersion);
  const bumpData = useAppStore((s) => s.bumpData);

  const [tab, setTab] = useState<'summary' | 'manage'>('summary');
  const [deptFilter, setDeptFilter] = useState<Department | null>(null);
  const [loading, setLoading] = useState(true);
  const [stations, setStations] = useState<Station[]>([]);
  const [history, setHistory] = useState<StationAssignment[]>([]);
  const [stats, setStats] = useState<StationUsageSummary[]>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Station | null>(null);
  const [name, setName] = useState('');
  const [dept, setDept] = useState<Department>('SERVICE');

  useEffect(() => {
    let active = true;
    (async () => {
      if (!profile) return;
      try {
        const db = await getDb();
        const [stns, hist, st] = await Promise.all([
          listStations(db, profile.id, true),
          listStationHistory(db, profile.id, deptFilter, 120),
          listStationUsageStats(db, profile.id),
        ]);
        if (!active) return;
        setStations(stns);
        setHistory(hist);
        setStats(st);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [profile, deptFilter, dataVersion]);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setDept('SERVICE');
    setModalOpen(true);
  };

  const openEdit = (s: Station) => {
    setEditing(s);
    setName(s.name);
    setDept(s.department);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!profile) return;
    if (!name.trim()) {
      showAlert('Check Name', 'Station name is required.');
      return;
    }
    try {
      const db = await getDb();
      if (editing) {
        await renameStation(db, profile.id, editing.id, name, dept);
      } else {
        await upsertStation(db, profile.id, name, dept);
      }
      setModalOpen(false);
      bumpData();
    } catch (e) {
      showAlert('Error', (e as Error).message);
    }
  };

  const totalAssignments = stats.reduce((a, s) => a + s.count, 0);

  return (
    <Screen loading={loading}>
      <View style={styles.rowBetween}>
        <View style={{ flex: 1 }}>
          <SegmentedControl
            options={[
              { label: 'Duty Count', value: 'summary' },
              { label: 'Stations', value: 'manage' },
            ]}
            value={tab}
            onChange={setTab}
          />
        </View>
        <Button title="+ New" size="sm" onPress={openAdd} />
      </View>

      {tab === 'summary' ? (
        <>
          <View style={styles.chipRow}>
            <Chip label="All" selected={deptFilter === null} onPress={() => setDeptFilter(null)} />
            {DEPARTMENTS.map((d) => (
              <Chip
                key={d}
                label={departmentLabel(d)}
                selected={deptFilter === d}
                onPress={() => setDeptFilter(d)}
              />
            ))}
          </View>

          <SectionHeader title={`Station Duty Counts (${totalAssignments} total)`} />
          {stats.length === 0 ? (
            <EmptyState
              icon="business-outline"
              title="No station duties yet"
              message="Pick stations when you log a duty day on the Calendar to track how many days you worked each station."
            />
          ) : (
            <Card style={{ padding: 0, gap: 0 }}>
              {stats
                .filter((st) => !deptFilter || st.department === deptFilter)
                .map((st, idx) => (
                  <View
                    key={`${st.department}-${st.stationName}`}
                    style={[
                      styles.statRow,
                      idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                    ]}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={styles.rowLeft}>
                        <Text style={[styles.title, { color: colors.text }]}>{st.stationName}</Text>
                        <Badge
                          label={departmentLabel(st.department)}
                          tone={st.department === 'SERVICE' ? 'neutral' : 'accent'}
                        />
                      </View>
                      <Text style={[styles.muted, { color: colors.textMuted }]}>
                        Last worked {formatDate(st.lastWorked)}
                      </Text>
                    </View>
                    <Text style={[styles.countText, { color: colors.text }]}>
                      {st.count} {st.count === 1 ? 'day' : 'days'}
                    </Text>
                  </View>
                ))}
            </Card>
          )}

          {history.length > 0 ? (
            <>
              <SectionHeader title="Recent Station Log" />
              <View style={{ gap: 8 }}>
                {history.map((h) => (
                  <Card key={h.id}>
                    <View style={styles.rowBetween}>
                      <View style={styles.rowLeft}>
                        <Badge
                          label={departmentLabel(h.department)}
                          tone={h.department === 'SERVICE' ? 'neutral' : 'accent'}
                        />
                        <Text style={[styles.title, { color: colors.text }]}>{h.stationName}</Text>
                      </View>
                      <Text style={[styles.muted, { color: colors.textMuted }]}>
                        {formatDate(h.workDate)}
                      </Text>
                    </View>
                    {h.startTime || h.endTime ? (
                      <Text style={[styles.muted, { color: colors.textMuted }]}>
                        {h.startTime ?? '—'} – {h.endTime ?? '—'}
                      </Text>
                    ) : null}
                  </Card>
                ))}
              </View>
            </>
          ) : null}
        </>
      ) : stations.length === 0 ? (
        <EmptyState
          icon="business-outline"
          title="No stations yet"
          message="Add stations for Service or Production (e.g. Counter, Drive-Thru, Grill, Fries)."
          actionLabel="Add Station"
          onAction={openAdd}
        />
      ) : (
        DEPARTMENTS.map((d) => {
          const list = stations.filter((s) => s.department === d);
          return (
            <View key={d} style={{ gap: 8 }}>
              <SectionHeader title={`${departmentLabel(d)} (${list.length})`} />
              {list.length === 0 ? (
                <Card>
                  <Text style={[styles.muted, { color: colors.textMuted }]}>
                    No {departmentLabel(d)} stations yet.
                  </Text>
                </Card>
              ) : (
                list.map((s) => (
                  <Card key={s.id}>
                    <View style={styles.rowBetween}>
                      <View style={styles.rowLeft}>
                        <Text style={[styles.title, { color: colors.text }]}>{s.name}</Text>
                        {s.archived ? <Badge label="Hidden" tone="neutral" /> : null}
                      </View>
                    </View>
                    <View style={styles.actions}>
                      <Button
                        title="Rename"
                        size="sm"
                        variant="secondary"
                        onPress={() => openEdit(s)}
                      />
                      <Button
                        title={s.archived ? 'Show' : 'Hide'}
                        size="sm"
                        variant="secondary"
                        onPress={async () => {
                          if (!profile) return;
                          const db = await getDb();
                          await setStationArchived(db, profile.id, s.id, !s.archived);
                          bumpData();
                        }}
                      />
                      <Button
                        title="Delete"
                        size="sm"
                        variant="ghost"
                        onPress={() =>
                          confirmAction(
                            'Delete Station',
                            `Remove "${s.name}" from saved stations? Past duty counts stay intact.`,
                            async () => {
                              if (!profile) return;
                              const db = await getDb();
                              await deleteStation(db, profile.id, s.id);
                              bumpData();
                            },
                          )
                        }
                      />
                    </View>
                  </Card>
                ))
              )}
            </View>
          );
        })
      )}

      <Modal
        visible={modalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {editing ? 'Edit Station' : 'Add Station'}
            </Text>
            <SegmentedControl
              options={DEPARTMENTS.map((d) => ({ label: departmentLabel(d), value: d }))}
              value={dept}
              onChange={setDept}
            />
            <Input
              label="Station Name"
              value={name}
              onChangeText={setName}
              placeholder="e.g. Counter, Drive-Thru, Grill, Fries"
            />
            <View style={styles.actions}>
              <Button
                title="Cancel"
                variant="secondary"
                onPress={() => setModalOpen(false)}
                style={{ flex: 1 }}
              />
              <Button title="Save" onPress={handleSave} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  countText: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  title: { fontSize: 15, fontWeight: '700' },
  muted: { fontSize: 13 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { borderRadius: 16, borderWidth: 1, padding: 18, gap: 12 },
  modalTitle: { fontSize: 17, fontWeight: '700' },
});
