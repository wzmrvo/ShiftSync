import { holidayPayLabel } from '@/core/duty';
import { formatPeso, type Centavos } from '@/core/money';
import { scheduleLabel } from '@/core/payroll';
import { formatDate, formatHours, formatMonth, formatTime12 } from '@/core/time';
import type { MonthlySummaryResult, PayslipSnapshotData } from '@/db/repos/payroll';
import type { Profile } from '@/db/repos/profiles';

export function escapeHtml(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const BASE_CSS = `
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #141413; margin: 0; padding: 24px; font-size: 12px; line-height: 1.45; }
  .banner { background: #F7F6F2; border: 1px solid #D6D3CD; color: #44403C; padding: 8px 12px; border-radius: 6px; font-size: 11px; font-weight: 600; margin-bottom: 16px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #141413; padding-bottom: 12px; margin-bottom: 16px; }
  .title { font-size: 20px; font-weight: 800; color: #141413; margin: 0; }
  .subtitle { font-size: 12px; color: #57534E; margin-top: 2px; }
  .meta-grid { display: table; width: 100%; margin-bottom: 16px; border: 1px solid #E5E2DA; border-radius: 6px; }
  .meta-row { display: table-row; }
  .meta-cell { display: table-cell; padding: 8px 10px; border-bottom: 1px solid #E5E2DA; width: 50%; }
  .label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.4px; color: #6E6C66; }
  .val { font-weight: 600; color: #141413; margin-top: 2px; }
  h2 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.6px; color: #44403C; border-bottom: 1px solid #D6D3CD; padding-bottom: 4px; margin: 18px 0 8px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
  th, td { padding: 6px 8px; border-bottom: 1px solid #E5E2DA; text-align: left; vertical-align: top; }
  th { background: #F7F6F2; font-size: 10px; text-transform: uppercase; color: #57534E; font-weight: 700; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .total-row td { font-weight: 700; border-top: 2px solid #78716C; background: #F7F6F2; }
  .net-box { background: #141413; color: #FFFFFF; border-radius: 8px; padding: 14px 16px; display: flex; justify-content: space-between; align-items: center; margin-top: 12px; }
  .net-label { font-size: 13px; font-weight: 700; color: #F7F6F2; }
  .net-sub { font-size: 10px; color: #A8A29E; margin-top: 2px; }
  .net-val { font-size: 20px; font-weight: 800; color: #FFFFFF; }
  .muted { color: #6E6C66; font-size: 10px; }
  .page-break { page-break-before: always; }
`;

export function buildCutoffPayslipHtml(
  snapshot: PayslipSnapshotData,
  opts?: { version?: number; status?: string; actualReceived?: Centavos | null; notes?: string | null },
): string {
  const { profile, payroll } = snapshot;
  const p = payroll.period;

  const dailyRows = payroll.days
    .map((d) => {
      const shiftTime = `${formatTime12(d.startMin)}–${formatTime12(d.endMin)}`;
      const stationsText =
        d.stations.length > 0
          ? d.stations.map((s) => `${s.department === 'SERVICE' ? 'Svc' : 'Prod'}: ${s.name}`).join(', ')
          : '—';
      const holBadge = d.holidayPay !== 'NONE' ? holidayPayLabel(d.holidayPay) : '—';
      return `
        <tr>
          <td>${escapeHtml(formatDate(d.workDate))}</td>
          <td>${escapeHtml(d.shiftName)}<div class="muted">${escapeHtml(shiftTime)}</div></td>
          <td>${escapeHtml(stationsText)}</td>
          <td>${escapeHtml(holBadge)}</td>
          <td class="num">${escapeHtml(formatHours(d.regularMinutes))}</td>
          <td class="num">${escapeHtml(formatHours(d.overtimeMinutes))}</td>
          <td class="num">${escapeHtml(formatHours(d.nightDiffMinutes))}</td>
          <td class="num">${escapeHtml(formatPeso(d.regularPay + d.holidayPremium))}</td>
          <td class="num">${escapeHtml(formatPeso(d.overtimePay))}</td>
          <td class="num">${escapeHtml(formatPeso(d.nightDiffPay))}</td>
          <td class="num"><strong>${escapeHtml(formatPeso(d.totalPay))}</strong></td>
        </tr>
      `;
    })
    .join('');

  const statRows = payroll.statutory
    .map(
      (s) => `
      <tr>
        <td>${escapeHtml(s.label)} <span class="muted">(${escapeHtml(scheduleLabel(s.schedule))} · ${escapeHtml(s.basis)})</span></td>
        <td class="num">${escapeHtml(formatPeso(s.monthlyApplied))}</td>
        <td class="num">${escapeHtml(formatPeso(s.cutoffAmount))}</td>
      </tr>
    `,
    )
    .join('');

  const otherEarnRows = payroll.otherEarnings
    .map(
      (e) => `
      <tr>
        <td>${escapeHtml(e.label)}</td>
        <td class="num">—</td>
        <td class="num">${escapeHtml(formatPeso(e.amount))}</td>
      </tr>
    `,
    )
    .join('');

  const otherDedRows = payroll.otherDeductions
    .map(
      (d) => `
      <tr>
        <td>${escapeHtml(d.label)}</td>
        <td class="num">${escapeHtml(formatPeso(d.amount))}</td>
      </tr>
    `,
    )
    .join('');

  const varianceHtml =
    opts?.actualReceived !== null && opts?.actualReceived !== undefined
      ? `
      <div class="meta-grid" style="margin-top: 12px;">
        <div class="meta-row">
          <div class="meta-cell">
            <div class="label">Actual Salary Received</div>
            <div class="val">${escapeHtml(formatPeso(opts.actualReceived))}</div>
          </div>
          <div class="meta-cell">
            <div class="label">Difference (Actual − Estimate)</div>
            <div class="val">${escapeHtml(formatPeso(opts.actualReceived - payroll.netPay))}</div>
          </div>
        </div>
      </div>`
      : '';

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><style>${BASE_CSS}</style></head>
<body>
  <div class="banner">PERSONAL SALARY ESTIMATE — Generated locally by ShiftSync. Not an official employer payslip.</div>
  <div class="header">
    <div>
      <h1 class="title">ShiftSync Payslip</h1>
      <div class="subtitle">${escapeHtml(p.label)} • Expected Payday: ${escapeHtml(formatDate(p.payday))}</div>
    </div>
    <div style="text-align:right">
      <div class="val">${opts?.version ? `Saved #${opts.version}` : 'Estimate'}</div>
      <div class="muted">Saved ${escapeHtml(snapshot.finalizedAt.slice(0, 10))}</div>
    </div>
  </div>

  <div class="meta-grid">
    <div class="meta-row">
      <div class="meta-cell"><div class="label">Name</div><div class="val">${escapeHtml(profile.name)}${profile.employeeNo ? ` (${escapeHtml(profile.employeeNo)})` : ''}</div></div>
      <div class="meta-cell"><div class="label">Company / Branch</div><div class="val">${escapeHtml([profile.company, profile.branch].filter(Boolean).join(' • ') || '—')}</div></div>
    </div>
    <div class="meta-row">
      <div class="meta-cell"><div class="label">Position</div><div class="val">${escapeHtml(profile.position || '—')}</div></div>
      <div class="meta-cell"><div class="label">Duty Summary</div><div class="val">${payroll.totals.daysWorked} days • ${escapeHtml(formatHours(payroll.totals.workedMinutes))} (Paid breaks included)</div></div>
    </div>
  </div>

  <h2>Earnings</h2>
  <table>
    <thead><tr><th>Component</th><th class="num">Hours</th><th class="num">Amount</th></tr></thead>
    <tbody>
      <tr><td>Regular Hours</td><td class="num">${escapeHtml(formatHours(payroll.totals.regularMinutes))}</td><td class="num">${escapeHtml(formatPeso(payroll.totals.regularPay))}</td></tr>
      ${payroll.totals.holidayPremium > 0 ? `<tr><td>Holiday Pay (+30% / Double Pay)</td><td class="num">${payroll.totals.holidayDays} day(s)</td><td class="num">${escapeHtml(formatPeso(payroll.totals.holidayPremium))}</td></tr>` : ''}
      <tr><td>Overtime Hours</td><td class="num">${escapeHtml(formatHours(payroll.totals.overtimeMinutes))}</td><td class="num">${escapeHtml(formatPeso(payroll.totals.overtimePay))}</td></tr>
      <tr><td>Night Differential (22:00–06:00)</td><td class="num">${escapeHtml(formatHours(payroll.totals.nightDiffMinutes))}</td><td class="num">${escapeHtml(formatPeso(payroll.totals.nightDiffPay))}</td></tr>
      ${otherEarnRows}
      <tr class="total-row"><td colspan="2">Gross Earnings</td><td class="num">${escapeHtml(formatPeso(payroll.grossPay))}</td></tr>
    </tbody>
  </table>

  <h2>Deductions</h2>
  <table>
    <thead><tr><th>Statutory Contribution</th><th class="num">Monthly Share</th><th class="num">Cutoff Share</th></tr></thead>
    <tbody>
      ${statRows || '<tr><td colspan="3" class="muted">No statutory deductions configured.</td></tr>'}
      <tr class="total-row"><td colspan="2">Statutory Subtotal</td><td class="num">${escapeHtml(formatPeso(payroll.statutoryTotal))}</td></tr>
    </tbody>
  </table>

  ${otherDedRows ? `
  <table>
    <thead><tr><th>Other Deductions</th><th class="num">Amount</th></tr></thead>
    <tbody>
      ${otherDedRows}
      <tr class="total-row"><td>Other Deductions Subtotal</td><td class="num">${escapeHtml(formatPeso(payroll.otherDeductionsTotal))}</td></tr>
    </tbody>
  </table>` : ''}

  <div class="net-box">
    <div>
      <div class="net-label">Estimated Take-Home</div>
      <div class="net-sub">Gross ${escapeHtml(formatPeso(payroll.grossPay))} − Deductions ${escapeHtml(formatPeso(payroll.totalDeductions))}</div>
    </div>
    <div class="net-val">${escapeHtml(formatPeso(payroll.netPay))}</div>
  </div>
  ${varianceHtml}
  ${opts?.notes ? `<p class="muted" style="margin-top:8px;">Notes: ${escapeHtml(opts.notes)}</p>` : ''}

  <div class="page-break"></div>
  <h2>Daily Duty Breakdown — ${escapeHtml(p.label)}</h2>
  <table>
    <thead>
      <tr>
        <th>Date</th><th>Shift</th><th>Stations</th><th>Holiday</th>
        <th class="num">Reg</th><th class="num">OT</th><th class="num">ND</th>
        <th class="num">Reg+Hol</th><th class="num">OT Pay</th><th class="num">ND Pay</th><th class="num">Total</th>
      </tr>
    </thead>
    <tbody>
      ${dailyRows || '<tr><td colspan="11" class="muted">No duty days logged in this cutoff.</td></tr>'}
    </tbody>
  </table>
</body>
</html>`;
}

export function buildMonthlySummaryHtml(
  profile: Profile,
  summary: MonthlySummaryResult,
): string {
  const monthName = formatMonth(summary.year, summary.month);
  const { periodA, periodB } = summary;
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><style>${BASE_CSS}</style></head>
<body>
  <div class="banner">PERSONAL MONTHLY SALARY SUMMARY — Generated locally by ShiftSync. Not an official employer document.</div>
  <div class="header">
    <div>
      <h1 class="title">Monthly Summary — ${escapeHtml(monthName)}</h1>
      <div class="subtitle">${escapeHtml(profile.name)}${profile.company ? ` • ${escapeHtml(profile.company)}` : ''}${profile.branch ? ` (${escapeHtml(profile.branch)})` : ''}</div>
    </div>
  </div>

  <h2>Cutoff Comparison</h2>
  <table>
    <thead><tr><th>Metric</th><th class="num">1st Cutoff (${escapeHtml(periodA.period.start.slice(5))})</th><th class="num">2nd Cutoff (${escapeHtml(periodB.period.start.slice(5))})</th><th class="num">Monthly Total</th></tr></thead>
    <tbody>
      <tr><td>Duty Days</td><td class="num">${periodA.totals.daysWorked}</td><td class="num">${periodB.totals.daysWorked}</td><td class="num">${summary.daysWorked}</td></tr>
      <tr><td>Worked Hours</td><td class="num">${escapeHtml(formatHours(periodA.totals.workedMinutes))}</td><td class="num">${escapeHtml(formatHours(periodB.totals.workedMinutes))}</td><td class="num">${escapeHtml(formatHours(summary.workedMinutes))}</td></tr>
      <tr><td>Holiday Pay</td><td class="num">${escapeHtml(formatPeso(periodA.totals.holidayPremium))}</td><td class="num">${escapeHtml(formatPeso(periodB.totals.holidayPremium))}</td><td class="num">${escapeHtml(formatPeso(summary.holidayPremium))}</td></tr>
      <tr><td>Overtime Pay</td><td class="num">${escapeHtml(formatPeso(periodA.totals.overtimePay))}</td><td class="num">${escapeHtml(formatPeso(periodB.totals.overtimePay))}</td><td class="num">${escapeHtml(formatPeso(summary.overtimePay))}</td></tr>
      <tr><td>Night Diff Pay</td><td class="num">${escapeHtml(formatPeso(periodA.totals.nightDiffPay))}</td><td class="num">${escapeHtml(formatPeso(periodB.totals.nightDiffPay))}</td><td class="num">${escapeHtml(formatPeso(summary.nightDiffPay))}</td></tr>
      <tr><td>Gross Earnings</td><td class="num">${escapeHtml(formatPeso(periodA.grossPay))}</td><td class="num">${escapeHtml(formatPeso(periodB.grossPay))}</td><td class="num">${escapeHtml(formatPeso(summary.grossPay))}</td></tr>
      <tr><td>Total Deductions</td><td class="num">${escapeHtml(formatPeso(periodA.totalDeductions))}</td><td class="num">${escapeHtml(formatPeso(periodB.totalDeductions))}</td><td class="num">${escapeHtml(formatPeso(summary.totalDeductions))}</td></tr>
      <tr class="total-row"><td>Estimated Take-Home</td><td class="num">${escapeHtml(formatPeso(periodA.netPay))}</td><td class="num">${escapeHtml(formatPeso(periodB.netPay))}</td><td class="num">${escapeHtml(formatPeso(summary.netPay))}</td></tr>
    </tbody>
  </table>

  <h2>Statutory Contributions Reconciliation</h2>
  <table>
    <thead><tr><th>Contribution</th><th class="num">1st Cutoff</th><th class="num">2nd Cutoff</th><th class="num">Monthly Total</th></tr></thead>
    <tbody>
      ${summary.statutoryLines
        .map(
          (s) => `
        <tr>
          <td>${escapeHtml(s.label)} <span class="muted">(${escapeHtml(s.basis)})</span></td>
          <td class="num">${escapeHtml(formatPeso(s.firstCutoff))}</td>
          <td class="num">${escapeHtml(formatPeso(s.secondCutoff))}</td>
          <td class="num"><strong>${escapeHtml(formatPeso(s.monthlyTotal))}</strong></td>
        </tr>`,
        )
        .join('') || '<tr><td colspan="4" class="muted">No statutory deductions configured.</td></tr>'}
      <tr class="total-row"><td colspan="3">Total Statutory</td><td class="num">${escapeHtml(formatPeso(summary.statutoryTotal))}</td></tr>
    </tbody>
  </table>
</body>
</html>`;
}
