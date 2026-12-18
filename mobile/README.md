# ShiftSync Mobile App (`mobile/`)

Offline-first personal Android & iOS shift, station, holiday pay, and salary tracker.

## Stack

- **TypeScript** + **React Native 0.88** + **Expo SDK 58**
- **Navigation**: `expo-router` (4 Tabs: `Home`, `Calendar`, `Salary`, `Settings` + modal editors)
- **State**: `zustand`
- **Database**: `expo-sqlite` (`shiftsync.db`, schema v4)
- **PDF & Printing**: `expo-print` + `expo-sharing`
- **Notifications**: `expo-notifications`
- **Backup & Restore**: `expo-file-system`, `expo-document-picker`, `expo-crypto`
- **Testing**: `vitest` + Node `node:sqlite`

## Commands

```powershell
npm install            # Install dependencies
npm test               # Run Vitest unit & SQLite integration tests
npm run typecheck      # Run tsc --noEmit
npm run lint           # Run expo lint
npx expo-doctor        # Check Expo SDK compatibility
npx expo start         # Start Metro dev server (scan with Expo Go)
```
