import { PermissionsAndroid, Platform } from 'react-native';
import { create } from 'zustand';
import * as Native from '../../modules/spin-pip';
import { insertSession } from '../db/sessions';
import { playCue, stopCues } from '../lib/cues';
import {
  createEngine,
  newCueTracker,
  nextCues,
  pause,
  resume,
  skip,
  snapshot,
  summarize,
  trackerAt,
  type CueTracker,
  type EngineState,
  type Snapshot,
} from '../lib/engine';
import { formatClock } from '../lib/scale';
import { decideRestore, type RestoreDecision } from '../lib/restore';
import type { Plan, Segment } from '../lib/types';
import { clearActive, loadActive, saveActive } from './persist';
import { cueOptions, useSettings } from './settings';

/** Rides shorter than this aren't saved to history. */
export const MIN_SAVED_SEC = 60;

type Active = {
  planId: string;
  planName: string;
  engine: EngineState;
  snap: Snapshot;
};

type SessionStore = {
  active: Active | null;
  /** Set when a session ends and was saved; the session screen navigates to its summary. */
  lastSavedId: number | null;
  /** True when the last session ended and wasn't saved (too short). */
  lastDiscarded: boolean;
  start: (plan: Plan, segments: Segment[]) => void;
  togglePause: () => void;
  skip: () => void;
  stop: () => void;
  toggleCues: () => void;
  /**
   * Checks for a ride left behind by a crash or kill. Resumes or saves it when the answer is
   * obvious; otherwise returns the 'ask' decision for the UI to resolve with `resolveRestore`.
   */
  checkRestore: () => Extract<RestoreDecision, { kind: 'ask' }> | null;
  resolveRestore: (choice: 'resume' | 'end' | 'discard', d: Extract<RestoreDecision, { kind: 'ask' }>) => void;
};

/** How often the "still alive" timestamp is written while riding. */
const HEARTBEAT_MS = 10_000;

let tracker: CueTracker = newCueTracker();
let stopTicker: (() => void) | null = null;
let actionSub: { remove(): void } | null = null;
let lastNotified = '';
let lastPersisted = 0;

// Fast Refresh re-runs this module and creates a new store; stop the previous instance's
// ticker and listeners so it can't keep driving the notification as a ghost.
const g = globalThis as { __cadenceTeardown?: () => void };
const reloaded = g.__cadenceTeardown != null;
g.__cadenceTeardown?.();

const describe = (seg: Segment) =>
  `${seg.rpm[0]}–${seg.rpm[1]} RPM · Resistance ${seg.resistance} · ${seg.position === 'standing' ? 'Standing' : 'Seated'}`;

function syncNative(a: Active, force = false) {
  const voice = useSettings.getState().cueMode === 'voice';
  const { snap } = a;
  const key = `${snap.index}|${snap.paused}|${voice}`;
  if (!force && key === lastNotified) return;
  lastNotified = key;
  const n = {
    title: `${snap.segment.name} · ${snap.index + 1}/${a.engine.segments.length}`,
    text: snap.paused ? `Paused · ${formatClock(snap.totalRemainingMs / 1000)} left` : describe(snap.segment),
    endsAt: snap.segEndsAt,
    paused: snap.paused,
    voice,
    chip: snap.segment.name.slice(0, 10),
  };
  if (force) Native.startSessionNotification(n);
  else Native.updateSessionNotification(n);
  Native.setPipState({ enabled: true, paused: snap.paused, voice });
}

async function ensureNotificationPermission() {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return;
  try {
    await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS' as any);
  } catch {}
}

export const useSession = create<SessionStore>((set, get) => {
  const teardown = () => {
    stopTicker?.();
    stopTicker = null;
    actionSub?.remove();
    actionSub = null;
    Native.setPipState({ enabled: false, paused: false, voice: true });
    Native.stopSessionNotification();
    lastNotified = '';
  };

  const persist = (a: Active, now: number) => {
    lastPersisted = now;
    saveActive({ planId: a.planId, planName: a.planName, engine: a.engine, lastSeenAt: now });
  };

  /** Saves the ride to history (if long enough) and clears it. */
  const save = (a: { planId: string; planName: string; engine: EngineState }, now: number): number | null => {
    const sum = summarize(a.engine, now);
    if (sum.activeSec < MIN_SAVED_SEC) return null;
    return insertSession({
      planId: a.planId,
      planName: a.planName,
      startedAt: a.engine.startedAt,
      endedAt: now,
      plannedSec: sum.plannedSec,
      activeSec: sum.activeSec,
      completed: sum.completed,
      segmentsDone: sum.segmentsDone,
      segmentsTotal: sum.segmentsTotal,
      standingSec: sum.standingSec,
      avgResistance: sum.avgResistance,
      avgRpm: sum.avgRpm,
      effort: null,
      cueMode: useSettings.getState().cueMode,
    });
  };

  const finish = (now: number) => {
    const a = get().active;
    if (!a) return;
    teardown();
    clearActive();
    const savedId = save(a, now);
    set({ active: null, lastSavedId: savedId, lastDiscarded: savedId == null });
  };

  const tick = (now: number) => {
    const a = get().active;
    if (!a) return;
    const snap = snapshot(a.engine, now);
    const res = nextCues(tracker, snap, cueOptions());
    tracker = res.tracker;
    const mode = useSettings.getState().cueMode;
    for (const cue of res.cues) playCue(cue, mode, snap.segment);
    const next = { ...a, snap };
    set({ active: next });
    syncNative(next);
    if (snap.finished) finish(now);
    else if (now - lastPersisted >= HEARTBEAT_MS) persist(next, now);
  };

  const update = (fn: (e: EngineState, now: number) => EngineState) => {
    const a = get().active;
    if (!a) return;
    const now = Date.now();
    const engine = fn(a.engine, now);
    const next = { ...a, engine, snap: snapshot(engine, now) };
    set({ active: next });
    persist(next, now);
    syncNative(next);
    tick(now);
  };

  /** Starts driving an engine: notification, PiP, action buttons and the ticker. */
  const run = (planId: string, planName: string, engine: EngineState, resumed: boolean) => {
    if (get().active) teardown();
    void ensureNotificationPermission();
    const now = Date.now();
    const snap = snapshot(engine, now);
    tracker = resumed ? trackerAt(snap, cueOptions()) : newCueTracker();
    const active: Active = { planId, planName, engine, snap };
    set({ active, lastSavedId: null, lastDiscarded: false });
    persist(active, now);
    syncNative(active, true);
    actionSub = Native.addActionListener(onAction);
    stopTicker = Native.startTicker(250, tick);
    tick(now);
  };

  const onAction = (action: Native.PipAction) => {
    const s = get();
    if (action === 'togglePause') s.togglePause();
    else if (action === 'skip') s.skip();
    else if (action === 'toggleCues') s.toggleCues();
  };

  return {
    active: null,
    lastSavedId: null,
    lastDiscarded: false,

    start: (plan, segments) => run(plan.id, plan.name, createEngine(segments, Date.now()), false),

    togglePause: () => update((e, now) => (e.pausedAt == null ? pause(e, now) : resume(e, now))),

    skip: () => {
      stopCues();
      update((e, now) => skip(e, now));
    },

    stop: () => {
      stopCues();
      finish(Date.now());
    },

    toggleCues: () => {
      useSettings.getState().toggleCueMode();
      if (useSettings.getState().cueMode === 'quiet') stopCues();
      const a = get().active;
      if (a) syncNative(a);
    },

    checkRestore: () => {
      if (get().active) return null;
      const saved = loadActive();
      if (!saved) {
        // Nothing to restore: make sure no notification or PiP is left over from a dead process.
        teardown();
        return null;
      }
      const d = decideRestore(saved, Date.now());
      if (d.kind === 'resume') run(saved.planId, saved.planName, d.engine, true);
      else if (d.kind === 'finalize') {
        teardown();
        clearActive();
        const id = save(saved, d.at);
        if (id != null) set({ lastSavedId: id });
      } else {
        teardown();
        return d;
      }
      return null;
    },

    resolveRestore: (choice, d) => {
      const saved = loadActive();
      if (!saved) return;
      if (choice === 'resume') return run(saved.planId, saved.planName, d.resumeEngine, true);
      clearActive();
      if (choice === 'end') {
        const id = save(saved, d.endAt);
        if (id != null) set({ lastSavedId: id });
      }
    },
  };
});

g.__cadenceTeardown = () => {
  stopTicker?.();
  stopTicker = null;
  actionSub?.remove();
  actionSub = null;
};

// After a Fast Refresh the new store starts empty; pick the ride back up from disk.
if (reloaded) useSession.getState().checkRestore();
