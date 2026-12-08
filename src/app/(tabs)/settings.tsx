import Constants from 'expo-constants';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Speech from 'expo-speech';
import { useEffect, useState } from 'react';
import { Alert, Linking, Platform, Switch, View } from 'react-native';
import { exportBackup, exportCsv, importBackup } from '../../db/backup';
import { deleteAllSessions } from '../../db/sessions';
import { previewVoice } from '../../lib/cues';
import type { CueMode } from '../../lib/types';
import { useSettings, type Vibration } from '../../store/settings';
import { Card, LargeHeader, Row, Screen, SectionTitle, SegmentedControl, Stepper } from '../../ui/Layout';
import { Tap } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { space, useTheme } from '../../ui/theme';

/** A labelled control inside a card, with an optional hint underneath. */
function Field({ label, hint, children, last }: { label?: string; hint?: string; children: React.ReactNode; last?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ paddingVertical: space(3), borderBottomWidth: last ? 0 : 0.5, borderBottomColor: c.separator }}>
      {label ? (
        <Text color="secondary" style={{ marginBottom: space(2) }}>
          {label}
        </Text>
      ) : null}
      {children}
      {hint ? (
        <Text variant="caption" color="tertiary" style={{ marginTop: space(2) }}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

function Toggle({ label, value, onChange, hint, last }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string; last?: boolean }) {
  const { c } = useTheme();
  return (
    <Field hint={hint} last={last}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text>{label}</Text>
        <Switch value={value} onValueChange={onChange} trackColor={{ true: c.accent, false: c.fill }} thumbColor="#fff" />
      </View>
    </Field>
  );
}

const ACCENTS = [
  { key: 'en-US', label: 'US' },
  { key: 'en-GB', label: 'UK' },
  { key: 'en-AU', label: 'AU' },
  { key: 'en-IN', label: 'IN' },
] as const;

/** Installed English voices grouped by accent, e.g. { 'en-US': ['en-us-x-sfg-local', …] }. */
function useEnglishVoices(): Record<string, string[]> {
  const [voices, setVoices] = useState<Record<string, string[]>>({});
  useEffect(() => {
    let alive = true;
    Speech.getAvailableVoicesAsync()
      .then((all) => {
        if (!alive) return;
        const out: Record<string, string[]> = {};
        for (const v of all) {
          const lang = v.language?.replace('_', '-');
          if (!ACCENTS.some((a) => a.key.toLowerCase() === lang?.toLowerCase())) continue;
          if (/network|notinstalled/i.test(v.identifier)) continue;
          const key = ACCENTS.find((a) => a.key.toLowerCase() === lang.toLowerCase())!.key;
          (out[key] ??= []).push(v.identifier);
        }
        Object.values(out).forEach((list) => list.sort());
        setVoices(out);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return voices;
}

function VoicePicker() {
  const voiceId = useSettings((s) => s.voiceId);
  const set = useSettings((s) => s.set);
  const voices = useEnglishVoices();
  const accents = ACCENTS.filter((a) => voices[a.key]?.length);
  const current = Object.entries(voices).find(([, ids]) => voiceId != null && ids.includes(voiceId));
  const accent = current?.[0] ?? 'default';
  const list = current?.[1] ?? [];
  const pick = (id: string | null) => {
    set({ voiceId: id });
    setTimeout(previewVoice, 50);
  };
  return (
    <>
      <Field label="Accent" last={accent === 'default'}>
        <SegmentedControl
          options={['default', ...accents.map((a) => a.key)]}
          value={accent}
          format={(k) => (k === 'default' ? 'Default' : ACCENTS.find((a) => a.key === k)!.label)}
          onChange={(k) => pick(k === 'default' ? null : voices[k][0])}
        />
      </Field>
      {accent !== 'default' && list.length > 1 ? (
        <Stepper label="Voice" value={list.indexOf(voiceId!) + 1} min={1} max={list.length} format={(v) => `${v} of ${list.length}`} onChange={(v) => pick(list[v - 1])} />
      ) : null}
    </>
  );
}

export default function SettingsScreen() {
  const { c } = useTheme();
  const s = useSettings();
  const set = s.set;
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      Alert.alert('Something went wrong', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const onImport = () =>
    run(async () => {
      const r = await importBackup();
      if (r.canceled) return;
      if (r.error != null) return Alert.alert('Can’t import this file', r.error);
      const parts = [`${r.rides} ${r.rides === 1 ? 'ride' : 'rides'}`, r.plans ? `${r.plans} ${r.plans === 1 ? 'plan' : 'plans'}` : ''].filter(Boolean);
      const extra = [r.duplicates ? `${r.duplicates} already in History` : '', r.skipped ? `${r.skipped} unreadable` : ''].filter(Boolean).join(', ');
      if (r.rides === 0 && r.plans === 0) return Alert.alert('Nothing new', `Everything in this backup is already in Cadence.${r.skipped ? ` ${r.skipped} unreadable entries were skipped.` : ''}`);
      Alert.alert('Import complete', `Imported ${parts.join(' and ')}.${extra ? ` Skipped ${extra}.` : ''}`);
    });

  const onDeleteAll = () =>
    Alert.alert('Delete all history?', 'Every saved ride and its stats will be removed. Your plans stay. Export a backup first if you might want them back.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete all', style: 'destructive', onPress: deleteAllSessions },
    ]);

  const version = Constants.expoConfig?.version ?? '1.0.0';

  return (
    <Screen>
      <LargeHeader title="Settings" />

      <SectionTitle>Cues</SectionTitle>
      <Card style={{ paddingVertical: 0 }}>
        <Field label="Default mode" hint={s.cueMode === 'voice' ? 'Spoken announcements over your music, which dips while Cadence talks.' : 'Beeps and vibration only. Nothing is spoken.'}>
          <SegmentedControl options={['voice', 'quiet'] as CueMode[]} value={s.cueMode} format={(v) => (v === 'voice' ? 'Voice' : 'Beep + vibration')} onChange={(v) => set({ cueMode: v })} />
        </Field>
        <Field label="Announce the next segment">
          <SegmentedControl options={[5, 10, 15]} value={s.announceLead} format={(v) => `${v} s before`} onChange={(v) => set({ announceLead: v })} />
        </Field>
        <Toggle label="3‑2‑1 countdown beeps" value={s.countdownBeeps} onChange={(v) => set({ countdownBeeps: v })} />
        <Field label="Vibration" last>
          <SegmentedControl<Vibration> options={['off', 'light', 'strong']} value={s.vibration} format={(v) => v[0].toUpperCase() + v.slice(1)} onChange={(v) => set({ vibration: v })} />
        </Field>
      </Card>

      <SectionTitle>Voice</SectionTitle>
      <Card style={{ paddingVertical: space(1) }}>
        <Stepper label="Speed" value={Math.round(s.voiceRate * 10)} step={1} min={8} max={13} format={(v) => `${(v / 10).toFixed(1)}×`} onChange={(v) => set({ voiceRate: v / 10 })} />
        <VoicePicker />
      </Card>
      <Tap onPress={previewVoice} style={{ alignSelf: 'flex-start', paddingVertical: space(3), paddingHorizontal: space(4) }}>
        <Text color="accent" weight="medium">
          ▶︎ Preview voice
        </Text>
      </Tap>

      <SectionTitle>Ride</SectionTitle>
      <Card style={{ paddingVertical: 0 }}>
        <Toggle label="Keep screen on during a ride" value={s.keepAwake} onChange={(v) => set({ keepAwake: v })} last={Platform.OS !== 'android'} />
        {Platform.OS === 'android' ? (
          <Tap
            onPress={() =>
              IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.APPLICATION_DETAILS_SETTINGS, {
                data: `package:${Constants.expoConfig?.android?.package ?? 'com.cadence.spintimer'}`,
              }).catch(() => Linking.openSettings())
            }
          >
            <Field hint="Set Battery to “Unrestricted” so Samsung never pauses the timer in the background." last>
              <Text color="accent">Battery settings</Text>
            </Field>
          </Tap>
        ) : null}
      </Card>

      <SectionTitle>Data</SectionTitle>
      <Card padded={false} style={{ opacity: busy ? 0.5 : 1 }}>
        <Row title="Export backup" subtitle="All rides and your plans, as a JSON file" onPress={() => run(exportBackup)} />
        <Row title="Export as spreadsheet" subtitle="Rides as CSV, for Sheets or Excel" onPress={() => run(exportCsv)} />
        <Row title="Import backup" subtitle="Adds rides and plans; duplicates are skipped" onPress={onImport} last />
      </Card>
      <Tap onPress={onDeleteAll} style={{ alignSelf: 'flex-start', paddingVertical: space(3), paddingHorizontal: space(4) }}>
        <Text color="danger" weight="medium">
          Delete all history
        </Text>
      </Tap>

      <Text variant="caption" color="tertiary" center style={{ marginTop: space(6) }}>
        Cadence {version}
      </Text>
      <View style={{ height: space(2), backgroundColor: c.bg }} />
    </Screen>
  );
}
