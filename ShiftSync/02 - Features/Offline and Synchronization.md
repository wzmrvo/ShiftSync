---
type: feature
status: confirmed
---

# Offline and Synchronization

## Full offline mode
Confirmed requirement.

Offline personal modules:
- Calendar.
- Shift management.
- Attendance.
- Station history.
- Payroll estimates.
- Payslip generation using available local data.
- Personal reminders.
- Previously synchronized workplace information.

Online-required operations:
- New account registration.
- Google authentication.
- Password recovery.
- Joining or leaving a workplace.
- Company and branch administration.
- Publishing announcements.
- Cloud synchronization.

An existing authenticated user should be able to use offline mode with a securely stored session, subject to expiry and security rules.

## Architecture
- Local-first storage using SQLite.
- Cloud backend using Node.js and Express.
- Cloud database using MySQL and Prisma.
- Queue unsynchronized changes.
- Retry failed synchronization.
- Show sync status.
- Avoid duplicate records.
- Handle deletions correctly.
- Maintain user-specific data isolation.

## Smart conflict handling
Confirmed.

Safe independent changes should merge automatically.

Important conflicts, especially clock-in/out corrections and payslip adjustments, should require user review.

Preserve original records, edit history, device attribution, and pending changes. Recalculate payroll after relevant attendance conflicts are resolved.

Do not use blind latest-write-wins for critical payroll records.
