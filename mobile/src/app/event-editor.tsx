import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text } from 'react-native';

import { todayLocal } from '@/core/time';
import { getDb } from '@/db/client';
import {
  createEvent,
  deleteEvent,
  getEvent,
  updateEvent,
  validateEvent,
} from '@/db/repos/events';
import { useAppStore } from '@/store/useAppStore';
import { Button, Card, ColorPicker, DateField, Input, Screen, confirmAction } from '@/ui/components';
import { SHIFT_COLORS, useAppTheme } from '@/ui/theme';

export default function EventEditorScreen() {
  const { id, date } = useLocalSearchParams<{ id?: string; date?: string }>();
  const { colors } = useAppTheme();
  const profile = useAppStore((s) => s.activeProfile);
  const bumpData = useAppStore((s) => s.bumpData);

  const isEdit = Boolean(id);
  const [loading, setLoading] = useState(Boolean(id));
  const [saving, setSaving] = useState(false);

  const [evDate, setEvDate] = useState(date ?? todayLocal());
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [color, setColor] = useState('#7C3AED');

  useEffect(() => {
    if (!id || !profile) return;
    (async () => {
      try {
        const db = await getDb();
        const ev = await getEvent(db, profile.id, id);
        if (ev) {
          setEvDate(ev.date);
          setTitle(ev.title);
          setNotes(ev.notes ?? '');
          setColor(ev.color);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [id, profile]);

  const handleSave = async () => {
    if (!profile || saving) return;
    const payload = { date: evDate, title, notes, color };
    const err = validateEvent(payload);
    if (err) {
      Alert.alert('Validation Error', err);
      return;
    }
    setSaving(true);
    try {
      const db = await getDb();
      if (id) {
        await updateEvent(db, profile.id, id, payload);
      } else {
        await createEvent(db, profile.id, payload);
      }
      bumpData();
      router.back();
    } catch (e) {
      Alert.alert('Save Failed', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!profile || !id) return;
    confirmAction('Delete Event', `Delete "${title}"?`, async () => {
      const db = await getDb();
      await deleteEvent(db, profile.id, id);
      bumpData();
      router.back();
    });
  };

  return (
    <Screen loading={loading}>
      <Card>
        <DateField label="Event Date" date={evDate} onChange={setEvDate} />
        <Input
          label="Event Title"
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. Crew meeting, Uniform pickup"
        />
        <Text style={[styles.label, { color: colors.textMuted }]}>Color</Text>
        <ColorPicker colorsList={SHIFT_COLORS} selected={color} onSelect={setColor} />
        <Input
          label="Notes (Optional)"
          value={notes}
          onChangeText={setNotes}
          multiline
          placeholder="Optional details"
        />
      </Card>

      <Button
        title={isEdit ? 'Save Event' : 'Add Event'}
        loading={saving}
        onPress={handleSave}
      />
      {isEdit ? <Button title="Delete Event" variant="danger" onPress={handleDelete} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },
});
