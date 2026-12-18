# ShiftSync

**Your shifts. Your time. Your earnings.**

ShiftSync is a personal, offline-first mobile shift, station, and salary tracker for **Android** and **iOS** built with **TypeScript**, **React Native**, **Expo (SDK 58)**, **Expo Router**, **Zustand**, and **SQLite**.

All personal data stays locally on your device in SQLite. Internet access is used solely to optionally update official Philippine holiday dates (with 2026–2027 proclamation data cached locally).

## Tabs & Features

1. **Home** — Daily overview showing today's duty or 1-tap shift preset quick-log, current cutoff estimated take-home pay, upcoming duties, next Philippine holiday, and quick shortcuts.
2. **Calendar** — Monthly calendar showing duty days, Philippine holidays, paydays (19th & 4th), and custom events. Tap any date to log a shift preset (`Opening` 6am–12pm, `Mid` 12pm–6pm, `Closing` 6pm–12am, `Graveyard` 12am–6am, or custom), pick stations worked, add overtime hours, and select Holiday Pay (`Normal`, `+30%`, or `Double Pay 2×`).
3. **Salary** — 1st–15th and 16th–month-end cutoffs + Full Month summary, showing Regular, Holiday Pay, Overtime, Night Differential (22:00–06:00), Extra Earnings, SSS / PhilHealth / Pag-IBIG (configurable per agency: 1st–15th, 16th–End, or 50/50 split; defaults to SSS on 1st–15th and PhilHealth + Pag-IBIG on 16th–End), Other Deductions, PDF export, and printing.
4. **Settings** — Pay rates & statutory monthly basis, station duty counts, shift presets, saved payslips, Auto/Light/Dark theme, reminders, PH holidays update, local backup/restore, and local profiles with optional PIN.

## Running in Visual Studio Code

```powershell
cd c:\Users\Admin\Projects\ShiftSync\mobile
npm install
npm test
npm run typecheck
npm run lint
npx expo start
```

Scan the QR code in **Expo Go** on Android (`npx expo start --tunnel` if local Wi-Fi blocks connections).

## Building an Android APK (EAS Build)

```powershell
cd c:\Users\Admin\Projects\ShiftSync\mobile
npx eas-cli login
npx eas-cli init
npx eas-cli build --platform android --profile preview
```
