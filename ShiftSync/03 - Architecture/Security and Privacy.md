---
type: architecture
status: requirements
---

# Security and Privacy

ShiftSync stores employment and payroll information.

Requirements:
- Secure authentication.
- HTTPS.
- Role-based authorization.
- User-specific data isolation.
- Secure local storage.
- Protected authentication tokens.
- Server-side database access.
- Audit history for sensitive changes.
- Secure account deletion.
- Cloud backups and recovery planning.
- Appropriate data retention policies.

## Privacy boundary
Workplace membership does not grant access to another user's:
- Salary or hourly rate.
- Overtime earnings.
- Deductions.
- Payslips.
- Actual clock-in/out records.
- Personal notes.
- Private attendance details.

Workplace administrators cannot access private payroll by default.
