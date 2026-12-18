import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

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
  const file = new File(Paths.cache, `shiftsync-backup-${suffix}-${stamp}.json`);
  file.create({ overwrite: true });
  await file.write(JSON.stringify(payload, null, 2));
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
      dialogTitle: 'Export ShiftSync Backup',
      UTI: 'public.json',
    });
  }
  return file.uri;
}

export async function pickAndReadBackupFile(): Promise<ShiftSyncBackup | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }
  const asset = result.assets[0];
  const file = new File(asset.uri);
  const text = await file.text();
  return validateBackupJson(text);
}
