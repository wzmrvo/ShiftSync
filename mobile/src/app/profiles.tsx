import React, { useState } from 'react';
import { Alert, Modal, StyleSheet, Text, View } from 'react-native';

import { getDb } from '@/db/client';
import {
  createProfile,
  deleteProfile,
  setProfilePin,
  updateProfile,
  validateProfile,
  type Profile,
} from '@/db/repos/profiles';
import { generateSaltHex, hashPin, validatePinFormat } from '@/services/pin';
import { useAppStore } from '@/store/useAppStore';
import {
  Badge,
  Button,
  Card,
  ColorPicker,
  Input,
  PinPadModal,
  Screen,
  confirmAction,
} from '@/ui/components';
import { PROFILE_COLORS, useAppTheme } from '@/ui/theme';

export default function ProfilesScreen() {
  const { colors } = useAppTheme();
  const profiles = useAppStore((s) => s.profiles);
  const activeProfile = useAppStore((s) => s.activeProfile);
  const refreshMeta = useAppStore((s) => s.refreshMeta);
  const switchProfile = useAppStore((s) => s.switchProfile);
  const lockActiveProfile = useAppStore((s) => s.lockActiveProfile);

  const [editing, setEditing] = useState<Profile | 'new' | null>(null);
  const [name, setName] = useState('');
  const [employeeNo, setEmployeeNo] = useState('');
  const [company, setCompany] = useState('');
  const [branch, setBranch] = useState('');
  const [position, setPosition] = useState('');
  const [color, setColor] = useState(PROFILE_COLORS[0]);

  const [pinModalOpen, setPinModalOpen] = useState(false);

  const openEditor = (p: Profile | 'new') => {
    setEditing(p);
    if (p === 'new') {
      setName('');
      setEmployeeNo('');
      setCompany('');
      setBranch('');
      setPosition('');
      setColor(PROFILE_COLORS[profiles.length % PROFILE_COLORS.length]);
    } else {
      setName(p.name);
      setEmployeeNo(p.employeeNo ?? '');
      setCompany(p.company ?? '');
      setBranch(p.branch ?? '');
      setPosition(p.position ?? '');
      setColor(p.color);
    }
  };

  const handleSave = async () => {
    if (!editing) return;
    const payload = { name, employeeNo, company, branch, position, color };
    const err = validateProfile(payload);
    if (err) {
      Alert.alert('Validation Error', err);
      return;
    }
    const db = await getDb();
    if (editing === 'new') {
      const created = await createProfile(db, payload);
      setEditing(null);
      await switchProfile(created.id);
    } else {
      await updateProfile(db, editing.id, payload);
      setEditing(null);
      await refreshMeta();
    }
  };

  const handleSetPin = async (pin: string) => {
    if (!activeProfile) return;
    const err = validatePinFormat(pin);
    if (err) {
      Alert.alert('Invalid PIN', err);
      return;
    }
    const salt = generateSaltHex();
    const hash = await hashPin(pin, salt);
    const db = await getDb();
    await setProfilePin(db, activeProfile.id, hash, salt);
    setPinModalOpen(false);
    await refreshMeta();
    Alert.alert('PIN Saved', 'This local profile is now protected with a PIN.');
  };

  const handleRemovePin = () => {
    if (!activeProfile) return;
    confirmAction('Remove PIN', `Remove the PIN lock from "${activeProfile.name}"?`, async () => {
      const db = await getDb();
      await setProfilePin(db, activeProfile.id, null, null);
      await refreshMeta();
    });
  };

  const handleDelete = (p: Profile) => {
    if (profiles.length <= 1) {
      Alert.alert('Cannot Delete', 'You must keep at least one local profile.');
      return;
    }
    confirmAction(
      'Delete Profile',
      `Delete "${p.name}" and ALL of its shifts, attendance, stations, rates, and payslips?`,
      async () => {
        const db = await getDb();
        await deleteProfile(db, p.id);
        const remaining = profiles.filter((x) => x.id !== p.id);
        if (activeProfile?.id === p.id && remaining[0]) {
          await switchProfile(remaining[0].id);
        } else {
          await refreshMeta();
        }
      },
      'Delete Permanently',
    );
  };

  return (
    <Screen>
      <Card>
        <View style={styles.rowBetween}>
          <Text style={[styles.muted, { color: colors.textMuted, flex: 1 }]}>
            Profiles are stored locally and isolated from each other. No online login required.
          </Text>
          <Button title="+ New Profile" size="sm" onPress={() => openEditor('new')} />
        </View>
      </Card>

      <View style={{ gap: 10 }}>
        {profiles.map((p) => {
          const isActive = p.id === activeProfile?.id;
          return (
            <Card key={p.id}>
              <View style={styles.row}>
                <View style={[styles.avatar, { backgroundColor: p.color }]}>
                  <Text style={styles.avatarText}>{p.name.slice(0, 1).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <View style={styles.badges}>
                    <Text style={[styles.name, { color: colors.text }]}>{p.name}</Text>
                    {isActive ? <Badge label="Active" tone="success" /> : null}
                    {p.hasPin ? <Badge label="PIN Locked" tone="accent" /> : null}
                  </View>
                  <Text style={[styles.muted, { color: colors.textMuted }]}>
                    {[p.company, p.branch, p.position].filter(Boolean).join(' • ') ||
                      'Personal profile'}
                  </Text>
                  {p.employeeNo ? (
                    <Text style={[styles.muted, { color: colors.textMuted }]}>
                      ID: {p.employeeNo}
                    </Text>
                  ) : null}
                </View>
              </View>

              <View style={styles.actions}>
                {!isActive ? (
                  <Button
                    title="Switch"
                    size="sm"
                    onPress={() => void switchProfile(p.id)}
                  />
                ) : (
                  <>
                    <Button
                      title={p.hasPin ? 'Change PIN' : 'Set PIN'}
                      size="sm"
                      variant="secondary"
                      onPress={() => setPinModalOpen(true)}
                    />
                    {p.hasPin ? (
                      <>
                        <Button
                          title="Lock Now"
                          size="sm"
                          variant="secondary"
                          onPress={lockActiveProfile}
                        />
                        <Button
                          title="Remove PIN"
                          size="sm"
                          variant="ghost"
                          onPress={handleRemovePin}
                        />
                      </>
                    ) : null}
                  </>
                )}
                <Button
                  title="Edit"
                  size="sm"
                  variant="secondary"
                  onPress={() => openEditor(p)}
                />
                {profiles.length > 1 ? (
                  <Button
                    title="Delete"
                    size="sm"
                    variant="ghost"
                    onPress={() => handleDelete(p)}
                  />
                ) : null}
              </View>
            </Card>
          );
        })}
      </View>

      {/* Profile Editor Modal */}
      <Modal
        visible={editing !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setEditing(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {editing === 'new' ? 'New Local Profile' : 'Edit Profile'}
            </Text>
            <Input label="Full Name" value={name} onChangeText={setName} placeholder="e.g. Juan Dela Cruz" />
            <Input label="Employee ID (Optional)" value={employeeNo} onChangeText={setEmployeeNo} placeholder="Optional" />
            <Input label="Company (Optional)" value={company} onChangeText={setCompany} placeholder="e.g. McDonald's" />
            <Input label="Branch (Optional)" value={branch} onChangeText={setBranch} placeholder="e.g. Ayala North" />
            <Input label="Position (Optional)" value={position} onChangeText={setPosition} placeholder="e.g. Service Crew" />
            <Text style={[styles.kicker, { color: colors.textMuted }]}>Badge Color</Text>
            <ColorPicker colorsList={PROFILE_COLORS} selected={color} onSelect={setColor} />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
              <Button title="Cancel" variant="secondary" onPress={() => setEditing(null)} style={{ flex: 1 }} />
              <Button title="Save" onPress={handleSave} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>

      <PinPadModal
        visible={pinModalOpen}
        title="Set Local Profile PIN"
        subtitle="Choose a 4 to 6 digit PIN for this profile"
        onSubmit={handleSetPin}
        onCancel={() => setPinModalOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  name: { fontSize: 16, fontWeight: '700' },
  muted: { fontSize: 13 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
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
