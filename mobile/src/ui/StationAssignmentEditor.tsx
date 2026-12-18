import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { DEPARTMENTS, departmentLabel, type Department } from '@/db/repos/shifts';
import {
  validateAssignmentInput,
  type Station,
  type StationAssignmentInput,
} from '@/db/repos/stations';
import { Badge, Button, Chip, Input, SegmentedControl } from './components';
import { useAppTheme } from './theme';

export function StationAssignmentEditor({
  items,
  catalog,
  onChange,
}: {
  items: StationAssignmentInput[];
  catalog: Station[];
  onChange: (next: StationAssignmentInput[]) => void;
}) {
  const { colors } = useAppTheme();
  const [dept, setDept] = useState<Department>('SERVICE');
  const [newName, setNewName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [editingTimeIdx, setEditingTimeIdx] = useState<number | null>(null);
  const [timeStart, setTimeStart] = useState('');
  const [timeEnd, setTimeEnd] = useState('');

  const deptStations = catalog.filter((s) => s.department === dept && !s.archived);

  const isSelected = (name: string, d: Department) =>
    items.some(
      (i) => i.department === d && i.stationName.toLowerCase() === name.toLowerCase(),
    );

  const toggleStation = (name: string, d: Department) => {
    if (isSelected(name, d)) {
      onChange(
        items.filter(
          (i) => !(i.department === d && i.stationName.toLowerCase() === name.toLowerCase()),
        ),
      );
      setEditingTimeIdx(null);
    } else {
      onChange([...items, { department: d, stationName: name, startTime: null, endTime: null }]);
    }
  };

  const handleAddCustom = () => {
    const candidate: StationAssignmentInput = {
      department: dept,
      stationName: newName.trim(),
      startTime: null,
      endTime: null,
    };
    const err = validateAssignmentInput(candidate);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    if (!isSelected(candidate.stationName, dept)) {
      onChange([...items, candidate]);
    }
    setNewName('');
  };

  const openTimeEditor = (idx: number) => {
    const item = items[idx];
    setEditingTimeIdx(idx);
    setTimeStart(item.startTime ?? '');
    setTimeEnd(item.endTime ?? '');
  };

  const saveTime = (idx: number) => {
    const updated: StationAssignmentInput = {
      ...items[idx],
      startTime: timeStart.trim() || null,
      endTime: timeEnd.trim() || null,
    };
    const err = validateAssignmentInput(updated);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    onChange(items.map((it, i) => (i === idx ? updated : it)));
    setEditingTimeIdx(null);
  };

  return (
    <View style={styles.wrap}>
      <SegmentedControl
        options={DEPARTMENTS.map((d) => ({ label: departmentLabel(d), value: d }))}
        value={dept}
        onChange={setDept}
      />

      {deptStations.length > 0 ? (
        <View style={styles.chipRow}>
          {deptStations.map((s) => (
            <Chip
              key={s.id}
              label={s.name}
              selected={isSelected(s.name, dept)}
              onPress={() => toggleStation(s.name, dept)}
            />
          ))}
        </View>
      ) : null}

      <View style={styles.addRow}>
        <View style={{ flex: 1 }}>
          <Input
            value={newName}
            onChangeText={(t) => {
              setNewName(t);
              if (error) setError(null);
            }}
            placeholder={`Add ${departmentLabel(dept)} station (e.g. ${dept === 'SERVICE' ? 'Counter, Drive-Thru' : 'Grill, Fries'})`}
            error={error}
            onSubmitEditing={handleAddCustom}
          />
        </View>
        <Button title="Add" size="sm" variant="secondary" onPress={handleAddCustom} />
      </View>

      {items.length > 0 ? (
        <View style={styles.selectedList}>
          {items.map((item, idx) => (
            <View
              key={`${item.department}-${item.stationName}-${idx}`}
              style={[styles.selectedItem, { borderColor: colors.border }]}>
              <View style={styles.itemRow}>
                <View style={styles.itemLeft}>
                  <Badge
                    label={item.department === 'SERVICE' ? 'Service' : 'Prod'}
                    tone={item.department === 'SERVICE' ? 'neutral' : 'accent'}
                  />
                  <Text style={[styles.itemName, { color: colors.text }]}>{item.stationName}</Text>
                  {item.startTime || item.endTime ? (
                    <Text style={[styles.itemTime, { color: colors.textMuted }]}>
                      {item.startTime || '—'}–{item.endTime || '—'}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.itemActions}>
                  <Pressable onPress={() => openTimeEditor(idx)} hitSlop={8}>
                    <Text style={[styles.link, { color: colors.textMuted }]}>
                      {item.startTime ? 'Edit time' : '+ Time'}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setEditingTimeIdx(null);
                      onChange(items.filter((_, i) => i !== idx));
                    }}
                    hitSlop={8}>
                    <Ionicons name="close" size={18} color={colors.textMuted} />
                  </Pressable>
                </View>
              </View>

              {editingTimeIdx === idx ? (
                <View style={styles.timeEditRow}>
                  <View style={{ flex: 1 }}>
                    <Input
                      value={timeStart}
                      onChangeText={setTimeStart}
                      placeholder="Start 06:00"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Input
                      value={timeEnd}
                      onChangeText={setTimeEnd}
                      placeholder="End 09:00"
                    />
                  </View>
                  <Button title="OK" size="sm" onPress={() => saveTime(idx)} />
                </View>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  addRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  selectedList: { gap: 6, marginTop: 2 },
  selectedItem: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8, gap: 8 },
  itemRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  itemLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, flexWrap: 'wrap' },
  itemName: { fontSize: 14, fontWeight: '600' },
  itemTime: { fontSize: 12 },
  itemActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  link: { fontSize: 12, fontWeight: '600' },
  timeEditRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
