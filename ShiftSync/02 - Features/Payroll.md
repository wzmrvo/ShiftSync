---
type: feature
status: confirmed-core
---

# Payroll

Payroll is a personal estimate based on actual attendance and configured pay rates. It must not be represented as official employer payroll.

## Cutoffs and expected paydays

| Cutoff | Period | Expected payday |
|---|---|---|
| First | 1st–15th | 19th |
| Second | 16th–month-end | 4th of following month |

## Configurable rates
- Regular hourly rate: editable.
- Overtime hourly rate: independently editable.
- Night differential rate: editable.
- Other earnings and adjustments: configurable.

## Overtime rule
The user does not want a forced 125% multiplier.

Overtime earnings:
`Actual overtime hours × configured overtime hourly rate`

Example:
- Regular rate: ₱80/hour.
- OT rate: ₱100/hour.
- OT hours: 2.
- OT earnings: ₱200.

Allow manual correction of OT hours and earnings. Preserve historical rates.

## Night differential
- Window: 22:00–06:00.
- Calculate qualifying hours from actual attendance.
- Support overnight shifts.
- Avoid double counting.
- Formula and interaction with overtime still need confirmation.

## Paid breaks
Paid breaks are included in paid hours and are not deducted.

## Deductions
- SSS: automatic calculation.
- PhilHealth: automatic calculation.
- Pag-IBIG: automatic calculation.
- Other deductions: manually editable.

## Statutory allocation
Monthly employee contributions are calculated monthly and split equally across the two cutoffs according to the user's chosen policy. Handle centavo rounding so the two allocations reconcile to the monthly total.

Use current official contribution schedules and effective dates. Allow reconciliation against the employer's actual payslip.

## Open questions
- Exact late and undertime calculation.
- Overtime crossing midnight.
- Night differential and overtime overlap.
- Holiday pay.
- Contribution bases and effective-date handling.
- Rounding rules.
