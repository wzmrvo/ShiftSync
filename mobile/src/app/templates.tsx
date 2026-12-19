import React, { useCallback, useEffect, useState } from 'react';
import { Modal, StyleSheet, Switch, Text, View } from 'react-native';

import { formatHours, formatTime12, isOvernight, shiftDurationMinutes } from '@/core/time';
import { getDb } from '@/db/client';
import {
  DEPARTMENTS,
  createTemplate,
  deleteTemplate,
  departmentLabel,
  listTemplates,
  setTemplateArchived,
  updateTemplate,
  validateTemplate,
  type Department,
  type ShiftTemplate,
} from '@/db/repos/shifts';
import { useAppStore } from '@/store/useAppStore';
import {
  Badge,
  Button,
  Card,
  Chip,
  ColorPicker,
  EmptyState,
  Input,
  Screen,
  TimeField,
  confirmAction,
  showAlert,
} from '@/ui/components';
import { SHIFT_COLORS, useAppTheme } from '@/ui/theme';

export default function TemplatesScreen() {
  const { colors } = useAppTheme();
  const profile = useAppStore((s) => s.activeProfile);
  const dataVersion = useAppStore((s) => s.dataVersion);
  const bumpData = useAppStore((s) => s.bumpData);

  const [loading, setLoading] = useState(true);
  const [showArchived, setShowArchived] = useState(false);
  const [templates, setTemplates] = useState<ShiftTemplate[]>([]);

  const [editing, setEditing] = useState<ShiftTemplate | 'new' | null>(null);
  const [name, setName] = useState('');
  const [startMin, setStartMin] = useState(6 * 60);
  const [endMin, setEndMin] = useState(12 * 60);
  const [color, setColor] = useState(SHIFT_COLORS[0]);
  const [department, setDepartment] = useState<Department | null>(null);
  const [description, setDescription] = useState('');

  const load = useCallback(async () => {
    if (!profile) return;
    try {
      const db = await getDb();
      setTemplates(await listTemplates(db, profile.id, showArchived));
    } finally {
      setLoading(false);
    }
  }, [profile, showArchived]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const openModal = (item: ShiftTemplate | 'new') => {
    setEditing(item);
    if (item === 'new') {
      setName('');
      setStartMin(6 * 60);
      setEndMin(12 * 60);
      setColor(SHIFT_COLORS[0]);
      setDepartment(null);
      setDescription('');
    } else {
      setName(item.name);
      setStartMin(item.startMin);
      setEndMin(item.endMin);
      setColor(item.color);
      setDepartment(item.department);
      setDescription(item.description ?? '');
    }
  };

  const handleSave = async () => {
    if (!profile || !editing) return;
    const payload = {
      name,
      startMin,
      endMin,
      color,
      department,
      description: description.trim() || null,
    };
    const err = validateTemplate(payload);
    if (err) {
      showAlert('Validation Error', err);
      return;
    }
    const db = await getDb();
    if (editing === 'new') {
      await createTemplate(db, profile.id, payload);
    } else {
      await updateTemplate(db, profile.id, editing.id, payload);
    }
    setEditing(null);
    bumpData();
  };

  return (
    <Screen loading={loading}>
      <Card>
        <View style={styles.rowBetween}>
          <Text style={[styles.muted, { color: colors.textMuted, flex: 1 }]}>
            Editing a template never modifies shifts already placed on your calendar.
          </Text>
          <Button title="+ New" size="sm" onPress={() => openModal('new')} />
        </View>
        <View style={styles.rowBetween}>
          <Text style={[styles.labelText, { color: colors.text }]}>Show Archived</Text>
          <Switch value={showArchived} onValueChange={setShowArchived} />
        </View>
      </Card>

      {templates.length === 0 ? (
        <EmptyState
          icon="layers-outline"
          title="No shift templates"
          message="Create reusable templates like Opening, Mid, Closing, or Graveyard."
          actionLabel="Create Template"
          onAction={() => openModal('new')}
        />
      ) : (
        <View style={{ gap: 10 }}>
          {templates.map((t) => {
            const dur = shiftDurationMinutes(t.startMin, t.endMin);
            return (
              <Card key={t.id}>
                <View style={styles.row}>
                  <View style={[styles.bar, { backgroundColor: t.color }]} />
                  <View style={{ flex: 1, gap: 3 }}>
                    <View style={styles.badges}>
                      <Text style={[styles.title, { color: colors.text }]}>{t.name}</Text>
                      {isOvernight(t.startMin, t.endMin) ? (
                        <Badge label="Overnight" tone="accent" />
                      ) : null}
                      {t.department ? (
                        <Badge label={departmentLabel(t.department)} tone="primary" />
                      ) : null}
                      {t.archived ? <Badge label="Archived" tone="neutral" /> : null}
                    </View>
                    <Text style={[styles.muted, { color: colors.textMuted }]}>
                      {formatTime12(t.startMin)} – {formatTime12(t.endMin)} ({formatHours(dur)})
                    </Text>
                    {t.description ? (
                      <Text style={[styles.muted, { color: colors.textMuted }]}>
                        {t.description}
                      </Text>
                    ) : null}
                  </View>
                </View>

                <View style={styles.actions}>
                  <Button
                    title="Edit"
                    size="sm"
                    variant="secondary"
                    onPress={() => openModal(t)}
                  />
                  <Button
                    title={t.archived ? 'Restore' : 'Archive'}
                    size="sm"
                    variant="secondary"
                    onPress={async () => {
                      if (!profile) return;
                      const db = await getDb();
                      await setTemplateArchived(db, profile.id, t.id, !t.archived);
                      bumpData();
                    }}
                  />
                  <Button
                    title="Delete"
                    size="sm"
                    variant="ghost"
                    onPress={() =>
                      confirmAction(
                        'Delete Template',
                        `Delete "${t.name}"? Existing calendar shifts will keep their times.`,
                        async () => {
                          if (!profile) return;
                          const db = await getDb();
                          await deleteTemplate(db, profile.id, t.id);
                          bumpData();
                        },
                      )
                    }
                  />
                </View>
              </Card>
            );
          })}
        </View>
      )}

      <Modal
        visible={editing !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setEditing(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {editing === 'new' ? 'New Shift Template' : 'Edit Template'}
            </Text>
            <Input label="Name" value={name} onChangeText={setName} placeholder="e.g. Opening" />
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <TimeField label="Start" minutes={startMin} onChange={setStartMin} />
              </View>
              <View style={{ flex: 1 }}>
                <TimeField label="End" minutes={endMin} onChange={setEndMin} />
              </View>
            </View>
            <Text style={[styles.kicker, { color: colors.textMuted }]}>Department</Text>
            <View style={styles.badges}>
              <Chip label="None" selected={department === null} onPress={() => setDepartment(null)} />
              {DEPARTMENTS.map((d) => (
                <Chip
                  key={d}
                  label={departmentLabel(d)}
                  selected={department === d}
                  onPress={() => setDepartment(d)}
                />
              ))}
            </View>
            <Text style={[styles.kicker, { color: colors.textMuted }]}>Color</Text>
            <ColorPicker colorsList={SHIFT_COLORS} selected={color} onSelect={setColor} />
            <Input
              label="Description (Optional)"
              value={description}
              onChangeText={setDescription}
              placeholder="Optional notes"
            />
            <View style={styles.actions}>
              <Button
                title="Cancel"
                variant="secondary"
                onPress={() => setEditing(null)}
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
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  bar: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  title: { fontSize: 15, fontWeight: '700' },
  muted: { fontSize: 13 },
  labelText: { fontSize: 14, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  kicker: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: { borderRadius: 16, borderWidth: 1, padding: 18, gap: 10 },
  modalTitle: { fontSize: 17, fontWeight: '700' },
});
