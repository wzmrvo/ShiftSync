import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import {
  buildCutoffPayslipHtml,
  buildMonthlySummaryHtml,
  escapeHtml,
} from './payslipHtml';

export { buildCutoffPayslipHtml, buildMonthlySummaryHtml, escapeHtml };

export async function exportPayslipPdf(html: string, title = 'ShiftSync Payslip'): Promise<string> {
  const { uri, base64 } = await Print.printToFileAsync({ html, base64: true });
  let shareUri = uri;

  if (base64) {
    const slug =
      title
        .replace(/[^a-zA-Z0-9-_]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'shiftsync-payslip';
    const outFile = new File(Paths.cache, `${slug}.pdf`);
    outFile.create({ overwrite: true });
    await outFile.write(base64, { encoding: 'base64' });
    shareUri = outFile.uri;
  }

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(shareUri, {
      mimeType: 'application/pdf',
      dialogTitle: title,
      UTI: 'com.adobe.pdf',
    });
  }
  return shareUri;
}

export async function printPayslip(html: string): Promise<void> {
  await Print.printAsync({ html });
}
