import { DarkTheme, DefaultTheme, ThemeProvider as NavThemeProvider, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useAppStore } from '@/store/useAppStore';
import { Button, PinPadModal } from '@/ui/components';
import { ThemeProvider, useAppTheme } from '@/ui/theme';

void SplashScreen.preventAutoHideAsync();

function AppShell() {
  const ready = useAppStore((s) => s.ready);
  const error = useAppStore((s) => s.error);
  const bootstrap = useAppStore((s) => s.bootstrap);
  const pinLocked = useAppStore((s) => s.pinLocked);
  const activeProfile = useAppStore((s) => s.activeProfile);
  const profiles = useAppStore((s) => s.profiles);
  const unlockWithPin = useAppStore((s) => s.unlockWithPin);
  const switchProfile = useAppStore((s) => s.switchProfile);

  const { mode, colors } = useAppTheme();
  const [pinError, setPinError] = useState<string | null>(null);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (ready || error) {
      void SplashScreen.hideAsync();
    }
  }, [ready, error]);

  if (error) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <Text style={[styles.title, { color: colors.text }]}>ShiftSync could not start</Text>
        <Text style={[styles.msg, { color: colors.textMuted }]}>{error}</Text>
        <Button title="Retry" onPress={() => void bootstrap()} style={{ marginTop: 14 }} />
      </View>
    );
  }

  if (!ready) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const navTheme = {
    ...(mode === 'dark' ? DarkTheme : DefaultTheme),
    colors: {
      ...(mode === 'dark' ? DarkTheme.colors : DefaultTheme.colors),
      background: colors.bg,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      primary: colors.primary,
    },
  };

  const unlockedAlternative = profiles.find((p) => !p.hasPin && p.id !== activeProfile?.id);

  return (
    <NavThemeProvider value={navTheme}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.bg },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="shift-editor" options={{ title: 'Duty Day' }} />
        <Stack.Screen name="event-editor" options={{ title: 'Event' }} />
        <Stack.Screen name="templates" options={{ title: 'Shift Presets' }} />
        <Stack.Screen name="stations" options={{ title: 'Stations & Duty Count' }} />
        <Stack.Screen name="rates" options={{ title: 'Pay Rates & Deductions' }} />
        <Stack.Screen name="payslips" options={{ title: 'Saved Payslips' }} />
        <Stack.Screen name="payslip/[id]" options={{ title: 'Payslip' }} />
        <Stack.Screen name="profiles" options={{ title: 'Profiles' }} />
      </Stack>

      <PinPadModal
        visible={pinLocked}
        title={`Unlock ${activeProfile?.name ?? 'Profile'}`}
        subtitle="Enter your profile PIN"
        error={pinError}
        onSubmit={async (pin) => {
          const ok = await unlockWithPin(pin);
          if (!ok) {
            setPinError('Incorrect PIN. Please try again.');
          } else {
            setPinError(null);
          }
        }}
        onCancel={
          unlockedAlternative
            ? () => {
                setPinError(null);
                void switchProfile(unlockedAlternative.id);
              }
            : undefined
        }
      />
    </NavThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AppShell />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  title: { fontSize: 18, fontWeight: '700' },
  msg: { fontSize: 14, textAlign: 'center', marginTop: 6 },
});
