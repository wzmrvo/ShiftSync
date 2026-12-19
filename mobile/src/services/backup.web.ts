import type { Db } from '@/db/types';
import {
  createBackupPayload as createBackupPayloadCore,
  restoreBackupPayload,
  validateBackupJson as validateBackupJsonCore,
  type ProfileTableName,
  type ShiftSyncBackup,
} from './backupCore';
import { expoSha256 } from './pin';

export { restoreBackupPayload, type ProfileTableName, type ShiftSyncBackup };

export async function createBackupPayload(db: Db, scope: 'all' | string): Promise<ShiftSyncBackup> {
  return createBackupPayloadCore(db, scope, expoSha256);
}

export async function validateBackupJson(rawJson: string): Promise<ShiftSyncBackup> {
  return validateBackupJsonCore(rawJson, expoSha256);
}

export async function exportBackupFile(db: Db, scope: 'all' | string): Promise<string> {
  const payload = await createBackupPayload(db, scope);
  const stamp = new Date().toISOString().slice(0, 10);
  const suffix = scope === 'all' ? 'all' : 'profile';
  const filename = `shiftsync-backup-${suffix}-${stamp}.json`;

  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return filename;
}

export async function pickAndReadBackupFile(): Promise<ShiftSyncBackup | null> {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return null;
  }

  const file = await new Promise<File | null>((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json,text/plain';
    input.style.display = 'none';

    let settled = false;
    let focusTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (focusTimer !== null) {
        clearTimeout(focusTimer);
        focusTimer = null;
      }
      window.removeEventListener('focus', onFocus);
      input.removeEventListener('change', onChange);
      input.removeEventListener('cancel', onCancel);
      if (input.parentNode) {
        input.parentNode.removeChild(input);
      }
    };

    const finish = (selected: File | null) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(selected);
    };

    const onChange = () => {
      const selected = input.files && input.files.length > 0 ? input.files[0] : null;
      finish(selected);
    };

    const onCancel = () => {
      finish(null);
    };

    // Fallback for browsers (including older iOS Safari) that don't always emit `cancel`.
    const onFocus = () => {
      focusTimer = setTimeout(() => {
        if (!settled && (!input.files || input.files.length === 0)) {
          finish(null);
        }
      }, 500);
    };

    input.addEventListener('change', onChange);
    input.addEventListener('cancel', onCancel);
    window.addEventListener('focus', onFocus, { once: true });

    document.body.appendChild(input);
    input.click();
  });

  if (!file) {
    return null;
  }

  const text = await file.text();
  return validateBackupJson(text);
}
