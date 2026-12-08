import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { buildBackup, newSessions, parseBackup, toCsv } from '../lib/backup';
import { listCustomPlans, savePlan } from './plans';
import { insertSessions, listSessions } from './sessions';

const stamp = () => new Date().toISOString().slice(0, 10);

async function share(name: string, content: string, mimeType: string) {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  await file.write(content);
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: 'Save or send your Cadence data' });
}

export async function exportBackup() {
  const backup = buildBackup(listSessions(100_000), listCustomPlans(), Date.now());
  await share(`cadence-backup-${stamp()}.json`, JSON.stringify(backup, null, 1), 'application/json');
}

export async function exportCsv() {
  await share(`cadence-rides-${stamp()}.csv`, toCsv(listSessions(100_000)), 'text/csv');
}

export type ImportResult = { canceled: true } | { canceled: false; error: string } | { canceled: false; error?: undefined; rides: number; plans: number; duplicates: number; skipped: number };

export async function importBackup(): Promise<ImportResult> {
  const picked = await File.pickFileAsync({ mimeTypes: ['application/json', 'text/plain', 'application/octet-stream'] });
  if (picked.canceled) return { canceled: true };
  const parsed = parseBackup(await picked.result.text());
  if (!parsed.ok) return { canceled: false, error: parsed.error };
  const { sessions, plans } = parsed.backup;
  const fresh = newSessions(sessions, listSessions(100_000));
  insertSessions(fresh);
  plans.forEach(savePlan);
  return { canceled: false, rides: fresh.length, plans: plans.length, duplicates: sessions.length - fresh.length, skipped: parsed.skipped };
}
