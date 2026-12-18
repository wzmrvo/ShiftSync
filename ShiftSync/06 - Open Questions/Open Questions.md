---
type: open-questions
status: active
---

# Open Questions

These are unresolved. Do not assume answers. Resolved items link to the [[05 - Decisions/Decision Register]].

## Attendance
- [x] Clock buttons, manual entry, or both? → Both (2026-12-18)
- [x] How should missed punches be corrected? → Manual correction with history (2026-12-18)
- [x] How should unscheduled shifts be represented? → Attendance without a scheduled shift, all regular (2026-12-18)

## Payroll
- [x] How should overtime crossing midnight be calculated? → OT = time after scheduled end; ND premium also applies (2026-12-18)
- [x] How should overtime and night differential overlap? → Both apply (2026-12-18)
- [x] Should holiday premiums be calculated? → Not in v1 (2026-12-18)
- [x] What is the exact late/undertime formula? → Actual hours only, no penalty (2026-12-18)
- [x] What contribution basis should be used for variable hourly workers? → User-entered monthly basis (2026-12-18)
- [x] What rounding and centavo rules apply? → 2nd cutoff takes remainder (2026-12-18)
- [ ] How should actual employer salary be reconciled? (Implemented as optional "actual salary received" + variance on payslip; workflow to be reviewed after testing.)

## Stations
- [x] Do station assignments need individual time intervals? → Optional (2026-12-18)

## Calendar
- [ ] What exactly does scalable calendar mean?
- [x] Are week and day views required? → Not in v1 (2026-12-18)
- [x] Which official source supplies Philippine holiday updates? → Server table seeded from proclamations (2026-12-18)

## Account and workplace
- [ ] What profile and employment fields are required?
- [ ] Is two-factor authentication required?
- [x] What exact permissions belong to each administrator role? → 4-level (2026-12-18)
- [ ] How should users report incorrect workplace listings or abuse?

## Architecture and operations
- [ ] Which cloud provider?
- [ ] What is the hosting budget?
- [ ] What backup retention period is needed?
- [ ] What device/session limits are needed?
- [ ] What are the offline session expiry rules?

## Product design
- [ ] Final navigation structure.
- [ ] Final visual identity and color system.
- [x] Dark/light theme requirements. → Both (2026-12-18)
- [ ] Empty, error, loading, and offline states.

## Statutory data verification
- [ ] Seeded SSS (Circular 2024-006), PhilHealth (5%, ₱10k–₱100k), Pag-IBIG (2%, ₱10k MFS) tables were taken from secondary sources on 2026-12-18; confirm against official circulars.
- [ ] Seeded 2026 (Proc. 1006) and 2027 (Proc. 1427) holidays from secondary sources; confirm against the Official Gazette. Eid holidays require separate proclamations.
