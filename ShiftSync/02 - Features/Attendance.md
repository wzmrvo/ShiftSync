---
type: feature
status: confirmed-core
---

# Attendance

## Core rule
Scheduled shift times and actual attendance times are separate records.

Example:
- Scheduled: 06:00–12:00
- Actual: 06:12–12:30

The app must preserve both values.

## Requirements
- Record actual clock-in and clock-out.
- Allow manual corrections.
- Compare scheduled and actual time.
- Track late arrival, undertime, and overtime.
- Support shifts crossing midnight.
- Preserve correction history.
- Attendance feeds payroll estimates.

## Paid break policy
The user's McDonald's arrangement provides paid breaks.
- Break time is paid.
- Do not subtract break time from paid hours.
- Do not automatically deduct a standard 30-minute or one-hour break.
- Default example: 06:00–12:00 equals six paid hours.

Keep employment configurations flexible for other users.

## Open decision
Attendance entry method is not finalized:
- Clock buttons.
- Manual entry.
- Both (recommended, not confirmed).
