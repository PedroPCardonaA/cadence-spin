import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import type { CueOptions } from '../lib/engine';
import type { CueMode } from '../lib/types';

export type Vibration = 'off' | 'light' | 'strong';

export type Settings = {
  cueMode: CueMode;
  lastMinutes: number;
  onboarded: boolean;
  /** Speech rate, 0.8–1.3 */
  voiceRate: number;
  /** expo-speech voice identifier; null = system default */
  voiceId: string | null;
  /** Seconds before a change to announce the next segment */
  announceLead: number;
  countdownBeeps: boolean;
  vibration: Vibration;
  keepAwake: boolean;
};

const KEY = 'settings.v1';
export const DEFAULT_SETTINGS: Settings = {
  cueMode: 'voice',
  lastMinutes: 30,
  onboarded: false,
  voiceRate: 1,
  voiceId: null,
  announceLead: 10,
  countdownBeeps: true,
  vibration: 'strong',
  keepAwake: true,
};
const FIELDS = Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[];

function load(): Settings {
  try {
    const raw = Storage.getItemSync(KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

type SettingsStore = Settings & {
  set: (patch: Partial<Settings>) => void;
  toggleCueMode: () => void;
};

export const useSettings = create<SettingsStore>((set, get) => ({
  ...load(),
  set: (patch) => {
    set(patch);
    const s = get();
    const out = Object.fromEntries(FIELDS.map((k) => [k, s[k]]));
    try {
      Storage.setItemSync(KEY, JSON.stringify(out));
    } catch {}
  },
  toggleCueMode: () => get().set({ cueMode: get().cueMode === 'voice' ? 'quiet' : 'voice' }),
}));

export const cueOptions = (): CueOptions => {
  const s = useSettings.getState();
  return { announceLead: s.announceLead, countdown: s.countdownBeeps };
};
