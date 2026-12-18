---
type: decision-register
status: active
---

# Decision Register

Only explicit user choices belong in the confirmed section. Recommendations must remain separate.

## Confirmed decisions

| Area | Decision |
|---|---|
| App name | ShiftSync |
| Platform | Android |
| Language/framework | TypeScript + React Native |
| Mobile tooling | Expo / Expo Go |
| Navigation | Expo Router |
| IDE | VS Code |
| ~~Backend~~ | ~~Node.js + Express~~ — **Superseded 2026-12-18: no backend** |
| ~~Database~~ | ~~MySQL~~ — **Superseded 2026-12-18** |
| ~~ORM~~ | ~~Prisma~~ — **Superseded 2026-12-18** |
| Offline database | SQLite (primary and only persistent store) |
| State management | Zustand |
| ~~Hosting~~ | ~~Cloud~~ — **Superseded 2026-12-18: no cloud** |
| Architecture | Personal, fully offline Android app. Internet used only to fetch Philippine holidays (cached locally). Distributed as APK via Quick Share/Bluetooth (2026-12-18) |
| Profiles | Local personal profiles, no online login; records isolated per profile; optional PIN (2026-12-18) |
| Backup | Local backup file export and restore (2026-12-18) |
| Calendar default | Month |
| Departments | Both Service and Production |
| Stations | Multiple stations per shift |
| Station names | Custom-entered |
| ~~Duty hours~~ | ~~Both scheduled and actual~~ — **Superseded 2026-12-18**: simplified calendar Duty Day + OT hours |
| Holidays | Automatic Philippine holidays and custom events |
| Payslip | Summary and detailed daily breakdown |
| Other deductions | Editable |
| Statutory deductions | Automatic SSS, PhilHealth, Pag-IBIG |
| ~~Statutory allocation~~ | ~~Monthly contributions split equally across two cutoffs~~ — **Superseded 2026-12-18**: configurable per agency (`1st–15th`, `16th–End`, or `50/50 split`), defaulting to SSS on `1st–15th` and PhilHealth + Pag-IBIG on `16th–End` |
| Break policy | Paid breaks, no break deduction |
| Overtime rate | Independently editable employer-provided hourly rate |
| Night differential window | 22:00–06:00 |
| ~~Workplace identity~~ | ~~Personal setup and shared directory~~ — **Superseded 2026-12-18**: company/branch are personal profile text fields only |
| ~~Workplace creation~~ | ~~Administrators only~~ — **Superseded 2026-12-18** |
| ~~Workplace membership~~ | ~~Open, immediate joining~~ — **Superseded 2026-12-18** |
| ~~Schedule visibility~~ | ~~Optional and field-level~~ — **Superseded 2026-12-18** |
| ~~Announcements~~ | ~~Optional module~~ — **Superseded 2026-12-18** |
| ~~Authentication~~ | ~~Email/password and Google~~ — **Superseded 2026-12-18: no login** |
| Offline functionality | Full offline mode |
| ~~Sync conflicts~~ | ~~Smart conflict handling~~ — **Superseded 2026-12-18: no sync** |
| ~~Implementation~~ | ~~Not authorized; planning only~~ — **Superseded 2026-12-18** |
| Implementation | **Authorized 2026-12-18** via Master Coding Execution Command |
| ~~Overtime hours~~ | ~~Time clocked after the scheduled shift end~~ — **Superseded 2026-12-18**: preset/custom shift + optional OT hours |
| ~~Late / undertime~~ | ~~Pay actual worked hours only; late/undertime tracked~~ — **Superseded 2026-12-18**: removed late/undertime tracking |
| Night differential rate | Extra peso amount per ND hour, added on top of regular/OT pay (2026-12-18) |
| ND + OT overlap | Both apply: OT rate for OT hours plus ND premium for the same hours, incl. OT crossing midnight (2026-12-18) |
| Statutory basis | User-entered monthly salary basis with effective date (2026-12-18) |
| Centavo split | 1st cutoff = half rounded down to centavo; 2nd cutoff takes remainder (2026-12-18) |
| ~~Workplace roles~~ (superseded 2026-12-18, no workplace system) | 4 levels: System admin (creates companies, appoints company admins); Company admin (creates branches, appoints branch admins, manages members, posts announcements); Branch admin (own branch members + announcements); Member (directory, join/leave, share own schedule) (2026-12-18) |
| ~~Attendance entry~~ | ~~Both clock buttons and manual entry~~ — **Superseded 2026-12-18**: removed clock-in/out; calendar Duty Day logging with presets + OT |
| ~~Unscheduled work~~ | ~~Allowed as attendance without a scheduled shift~~ — **Superseded 2026-12-18**: any duty day logged directly on calendar |
| ~~Holiday premiums~~ | ~~Not auto-calculated in v1~~ — **Superseded 2026-12-18** |
| Holiday pay | Per duty day choice on holiday dates: Normal (100%), +30% (Special Holiday), or Double Pay (2× Regular Holiday) on regular hours; OT still uses configured OT hourly rate; ND still adds on top (2026-12-18) |
| ~~Navigation & style~~ | ~~3 tabs~~ — **Superseded 2026-12-18**: 4 tabs (Home, Calendar, Salary, Settings); Crisp Ink Minimal light & dark theme; flexible across Android phones/tablets & iOS (iPhone/iPad) |
| Station intervals | Optional per-station start/end times (2026-12-18) |
| ~~Holiday source~~ | ~~Server-maintained table~~ — **Superseded 2026-12-18**: bundled proclamation data + online refresh, cached in SQLite |
| Themes | Light and dark (2026-12-18) |
| Calendar views (v1) | Month only; week/day deferred (2026-12-18) |
| ~~Sync conflicts~~ | ~~Smart merge~~ — **Superseded 2026-12-18: no sync** |

## Initial shift presets

- Opening: 06:00–12:00 (6:00 AM – 12:00 PM).
- Mid: 12:00–18:00 (12:00 PM – 6:00 PM) *(updated from 10:00–16:00 on 2026-12-18)*.
- Closing: 18:00–00:00 (6:00 PM – 12:00 AM) *(updated from 16:00–22:00 on 2026-12-18)*.
- Graveyard: 00:00–06:00 (12:00 AM – 6:00 AM) *(updated from 22:00–04:00 on 2026-12-18)*.

## Recommendations not yet confirmed
- ~~Attendance supports both clock buttons and manual entry.~~ Confirmed 2026-12-18.
- ~~Smart merge with manual resolution for critical conflicts.~~ Confirmed 2026-12-18.
- ~~Four-level workplace role hierarchy.~~ Confirmed 2026-12-18.
- ~~Dark and light themes.~~ Confirmed 2026-12-18.
- Week and day calendar views — deferred beyond v1.
- User intends to revise after testing the complete build.

## Change control
When a decision changes:
1. Record the new decision.
2. Mark the old decision as superseded.
3. Update affected feature and architecture notes.
4. Identify downstream impacts.
