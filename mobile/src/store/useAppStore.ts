import { create } from 'zustand';

import { getDb } from '@/db/client';
import {
  getMeta,
  getPinData,
  getSettings,
  listProfiles,
  saveSettings,
  setMeta,
  type Profile,
  type ProfileSettings,
} from '@/db/repos/profiles';
import { refreshHolidaysOnline, type HolidaySyncResult } from '@/services/holidays';
import { configureNotificationHandler, rescheduleReminders } from '@/services/notifications';
import { verifyPin } from '@/services/pin';

interface AppState {
  ready: boolean;
  error: string | null;
  profiles: Profile[];
  activeProfile: Profile | null;
  settings: ProfileSettings | null;
  pinLocked: boolean;
  dataVersion: number;

  bootstrap: () => Promise<void>;
  refreshMeta: () => Promise<void>;
  bumpData: () => void;
  switchProfile: (profileId: string) => Promise<void>;
  unlockWithPin: (pin: string) => Promise<boolean>;
  lockActiveProfile: () => void;
  updateSettings: (partial: Partial<Omit<ProfileSettings, 'profileId'>>) => Promise<void>;
  refreshHolidays: () => Promise<HolidaySyncResult>;
}

export const useAppStore = create<AppState>((set, get) => ({
  ready: false,
  error: null,
  profiles: [],
  activeProfile: null,
  settings: null,
  pinLocked: false,
  dataVersion: 0,

  bootstrap: async () => {
    try {
      configureNotificationHandler();
      const db = await getDb();
      const profiles = await listProfiles(db);
      let activeId = await getMeta(db, 'active_profile_id');
      let activeProfile = profiles.find((p) => p.id === activeId) ?? profiles[0] ?? null;
      if (activeProfile && activeProfile.id !== activeId) {
        activeId = activeProfile.id;
        await setMeta(db, 'active_profile_id', activeId);
      }
      const settings = activeProfile ? await getSettings(db, activeProfile.id) : null;
      const pinLocked = Boolean(activeProfile?.hasPin);
      set({
        ready: true,
        error: null,
        profiles,
        activeProfile,
        settings,
        pinLocked,
      });
      if (activeProfile && !pinLocked) {
        void rescheduleReminders(db, activeProfile.id);
      }
    } catch (e) {
      set({
        ready: false,
        error: (e as Error)?.message ?? 'Failed to initialize ShiftSync database.',
      });
    }
  },

  refreshMeta: async () => {
    const db = await getDb();
    const profiles = await listProfiles(db);
    let activeId = await getMeta(db, 'active_profile_id');
    let activeProfile = profiles.find((p) => p.id === activeId) ?? profiles[0] ?? null;
    if (activeProfile && activeProfile.id !== activeId) {
      await setMeta(db, 'active_profile_id', activeProfile.id);
    }
    const settings = activeProfile ? await getSettings(db, activeProfile.id) : null;
    set((s) => ({
      profiles,
      activeProfile,
      settings,
      dataVersion: s.dataVersion + 1,
    }));
  },

  bumpData: () => set((s) => ({ dataVersion: s.dataVersion + 1 })),

  switchProfile: async (profileId: string) => {
    const db = await getDb();
    const profiles = await listProfiles(db);
    const target = profiles.find((p) => p.id === profileId);
    if (!target) throw new Error('Profile not found.');
    await setMeta(db, 'active_profile_id', target.id);
    const settings = await getSettings(db, target.id);
    set((s) => ({
      profiles,
      activeProfile: target,
      settings,
      pinLocked: target.hasPin,
      dataVersion: s.dataVersion + 1,
    }));
    if (!target.hasPin) {
      void rescheduleReminders(db, target.id);
    }
  },

  unlockWithPin: async (pin: string) => {
    const active = get().activeProfile;
    if (!active) return false;
    const db = await getDb();
    const data = await getPinData(db, active.id);
    if (!data?.hash || !data.salt) {
      set({ pinLocked: false });
      return true;
    }
    const ok = await verifyPin(pin, data.hash, data.salt);
    if (ok) {
      set({ pinLocked: false });
      void rescheduleReminders(db, active.id);
    }
    return ok;
  },

  lockActiveProfile: () => {
    const active = get().activeProfile;
    if (active?.hasPin) set({ pinLocked: true });
  },

  updateSettings: async (partial) => {
    const current = get().settings;
    const active = get().activeProfile;
    if (!current || !active) return;
    const next: ProfileSettings = { ...current, ...partial, profileId: active.id };
    const db = await getDb();
    await saveSettings(db, next);
    set((s) => ({ settings: next, dataVersion: s.dataVersion + 1 }));
    void rescheduleReminders(db, active.id);
  },

  refreshHolidays: async () => {
    const db = await getDb();
    const res = await refreshHolidaysOnline(db);
    set((s) => ({ dataVersion: s.dataVersion + 1 }));
    return res;
  },
}));
