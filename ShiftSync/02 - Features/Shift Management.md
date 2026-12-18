---
type: feature
status: confirmed-core
---

# Shift Management

## Default templates

| Template | Start | End |
|---|---:|---:|
| Opening | 06:00 | 12:00 |
| Mid | 10:00 | 16:00 |
| Closing | 16:00 | 22:00 |
| Graveyard | 22:00 | 04:00 |

These are editable presets, not fixed mandatory schedules.

## Confirmed requirements
- Most shifts are around six hours, but shorter and longer shifts are possible.
- Users can create and edit reusable templates.
- Calendar shifts can be customized independently of templates.
- Editing a shift on a date must not change its reusable template.
- Overnight shifts must be supported.

## Proposed template fields
- Name.
- Start and end time.
- Calculated duration.
- Color.
- Description.

## Open questions
- Are templates personal only or can workplaces provide templates?
- How should shift changes be represented in history?
