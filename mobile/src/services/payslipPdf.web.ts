import {
  buildCutoffPayslipHtml,
  buildMonthlySummaryHtml,
  escapeHtml,
} from './payslipHtml';

export { buildCutoffPayslipHtml, buildMonthlySummaryHtml, escapeHtml };

function triggerHtmlDownload(html: string, title: string): void {
  const slug =
    title
      .replace(/[^a-zA-Z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'shiftsync-payslip';
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}.html`;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function printHtmlViaIframe(html: string, title?: string): Promise<void> {
  if (typeof document === 'undefined') {
    throw new Error('Printing is only available in a browser.');
  }

  const prevTitle = document.title;
  if (title) {
    document.title = title;
  }

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  iframe.setAttribute('aria-hidden', 'true');

  const cleanup = () => {
    if (title) {
      document.title = prevTitle;
    }
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  };

  try {
    await new Promise<void>((resolve, reject) => {
      let finished = false;
      const done = (err?: unknown) => {
        if (finished) return;
        finished = true;
        if (err) reject(err);
        else resolve();
      };

      iframe.onload = () => {
        try {
          const win = iframe.contentWindow;
          if (!win) {
            done(new Error('Could not open print frame.'));
            return;
          }
          win.focus();
          win.print();
          done();
        } catch (err) {
          done(err);
        }
      };

      iframe.onerror = () => done(new Error('Failed to load payslip for printing.'));
      iframe.srcdoc = html;
      document.body.appendChild(iframe);

      // Fallback in case Safari doesn't fire onload for srcdoc reliably.
      setTimeout(() => {
        if (finished) return;
        try {
          const win = iframe.contentWindow;
          if (win && win.document?.body?.innerHTML) {
            win.focus();
            win.print();
            done();
          }
        } catch (err) {
          done(err);
        }
      }, 300);
    });
  } finally {
    // Give the browser print dialog time to snapshot the iframe before removing it.
    setTimeout(cleanup, 1500);
  }
}

export async function exportPayslipPdf(html: string, title = 'ShiftSync Payslip'): Promise<string> {
  try {
    await printHtmlViaIframe(html, title);
    return title;
  } catch {
    triggerHtmlDownload(html, title);
    return `${title}.html`;
  }
}

export async function printPayslip(html: string): Promise<void> {
  await printHtmlViaIframe(html);
}
