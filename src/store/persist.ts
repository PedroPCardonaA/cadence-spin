import Storage from 'expo-sqlite/kv-store';
import type { SavedSession } from '../lib/restore';

const KEY = 'activeSession.v1';

export function saveActive(s: SavedSession) {
  try {
    Storage.setItemSync(KEY, JSON.stringify(s));
  } catch {}
}

export function loadActive(): SavedSession | null {
  try {
    const raw = Storage.getItemSync(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as SavedSession;
    return s?.engine?.segments?.length ? s : null;
  } catch {
    return null;
  }
}

export function clearActive() {
  try {
    Storage.removeItemSync(KEY);
  } catch {}
}
