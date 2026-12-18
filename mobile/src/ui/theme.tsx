import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';

import { useAppStore } from '@/store/useAppStore';

export interface AppTheme {
  mode: 'light' | 'dark';
  colors: {
    bg: string;
    surface: string;
    surfaceAlt: string;
    border: string;
    text: string;
    textMuted: string;
    primary: string;
    primarySoft: string;
    primaryText: string;
    success: string;
    successSoft: string;
    warning: string;
    warningSoft: string;
    danger: string;
    dangerSoft: string;
    accent: string;
    accentSoft: string;
    tabBar: string;
  };
}

const LIGHT_COLORS: AppTheme['colors'] = {
  bg: '#F7F6F2',
  surface: '#FFFFFF',
  surfaceAlt: '#EFECE6',
  border: '#E5E2DA',
  text: '#141413',
  textMuted: '#6E6C66',
  primary: '#18181B',
  primarySoft: '#EAE8E2',
  primaryText: '#FFFFFF',
  success: '#15803D',
  successSoft: '#DCFCE7',
  warning: '#A16207',
  warningSoft: '#FEF9C3',
  danger: '#B91C1C',
  dangerSoft: '#FEE2E2',
  accent: '#B45309',
  accentSoft: '#FEF3C7',
  tabBar: '#FFFFFF',
};

const DARK_COLORS: AppTheme['colors'] = {
  bg: '#0E0F11',
  surface: '#16181C',
  surfaceAlt: '#21242A',
  border: '#2A2D35',
  text: '#F4F3EF',
  textMuted: '#94979E',
  primary: '#F4F3EF',
  primarySoft: '#262930',
  primaryText: '#111214',
  success: '#22C55E',
  successSoft: '#0F2E1A',
  warning: '#FACC15',
  warningSoft: '#382D0B',
  danger: '#F87171',
  dangerSoft: '#3B1515',
  accent: '#F59E0B',
  accentSoft: '#3B2806',
  tabBar: '#121417',
};

export const PROFILE_COLORS = [
  '#18181B',
  '#B45309',
  '#15803D',
  '#1D4ED8',
  '#B91C1C',
  '#6D28D9',
  '#0F766E',
  '#BE185D',
];

export const SHIFT_COLORS = [
  '#D97706',
  '#059669',
  '#2563EB',
  '#4F46E5',
  '#DB2777',
  '#0D9488',
  '#DC2626',
  '#52525B',
];

const ThemeContext = createContext<AppTheme>({
  mode: 'light',
  colors: LIGHT_COLORS,
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const themePref = useAppStore((s) => s.settings?.theme ?? 'system');

  const value = useMemo<AppTheme>(() => {
    const mode: 'light' | 'dark' =
      themePref === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : themePref;
    return {
      mode,
      colors: mode === 'dark' ? DARK_COLORS : LIGHT_COLORS,
    };
  }, [systemScheme, themePref]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): AppTheme {
  return useContext(ThemeContext);
}
