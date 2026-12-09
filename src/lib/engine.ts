import type { Segment } from './types';

/**
 * Timestamp-based session timer. All functions are pure: state + `now` in, new state/snapshot out.
 * "Plan time" is the position on the plan timeline (what the countdown shows); skipping jumps it
 * forward without counting the skipped part as ridden.
 */
export type EngineState = {
  segments: Segment[];
  /** Start of each segment on the plan timeline (ms), plus the total at the end. */
  bounds: number[];
  startedAt: number;
  pausedAt: number | null;
  pausedMs: number;
  /** Skipped intervals on the plan timeline [from, to) in ms. */
  skips: [number, number][];
};

export type Snapshot = {
  index: number;
  segment: Segment;
  next: Segment | null;
  planElapsedMs: number;
  totalMs: number;
  totalRemainingMs: number;
  segElapsedMs: number;
  segRemainingMs: number;
  segDurationMs: number;
  /** 0..1 */
  progress: number;
  segProgress: number;
  paused: boolean;
  finished: boolean;
  /** Absolute epoch ms when the current segment ends if not paused (for native countdowns). */
  segEndsAt: number;
};

export type SessionSummary = {
  activeSec: number;
  plannedSec: number;
  segmentsDone: number;
  segmentsTotal: number;
  standingSec: number;
  avgResistance: number;
  avgRpm: number;
  completed: boolean;
};

export function createEngine(segments: Segment[], now: number): EngineState {
  const bounds = [0];
  for (const s of segments) bounds.push(bounds[bounds.length - 1] + s.seconds * 1000);
  return { segments, bounds, startedAt: now, pausedAt: null, pausedMs: 0, skips: [] };
}

const totalMsOf = (s: EngineState) => s.bounds[s.bounds.length - 1];
const skippedMs = (s: EngineState) => s.skips.reduce((a, [f, t]) => a + (t - f), 0);

/** Wall-clock time actually ridden (excludes pauses). */
function riddenMs(s: EngineState, now: number): number {
  const effectiveNow = s.pausedAt ?? now;
  return Math.max(0, effectiveNow - s.startedAt - s.pausedMs);
}

export function planElapsedMs(s: EngineState, now: number): number {
  return Math.min(totalMsOf(s), riddenMs(s, now) + skippedMs(s));
}

function indexAt(s: EngineState, planMs: number): number {
  const n = s.segments.length;
  for (let i = 0; i < n; i++) {
    if (planMs < s.bounds[i + 1]) return i;
  }
  return n - 1;
}

export function snapshot(s: EngineState, now: number): Snapshot {
  const total = totalMsOf(s);
  const planMs = planElapsedMs(s, now);
  const finished = planMs >= total;
  const index = indexAt(s, planMs);
  const segStart = s.bounds[index];
  const segEnd = s.bounds[index + 1];
  const segDurationMs = segEnd - segStart;
  const segElapsedMs = Math.min(segDurationMs, planMs - segStart);
  const segRemainingMs = Math.max(0, segEnd - planMs);
  return {
    index,
    segment: s.segments[index],
    next: s.segments[index + 1] ?? null,
    planElapsedMs: planMs,
    totalMs: total,
    totalRemainingMs: Math.max(0, total - planMs),
    segElapsedMs,
    segRemainingMs,
    segDurationMs,
    progress: total > 0 ? planMs / total : 1,
    segProgress: segDurationMs > 0 ? segElapsedMs / segDurationMs : 1,
    paused: s.pausedAt != null,
    finished,
    segEndsAt: now + segRemainingMs,
  };
}

/** Seconds before a segment change during which the visual change alert is shown. */
export const CHANGE_WINDOW_MS = 5000;

/** True in the last few seconds before a change to another segment (not while paused). */
export const isChangeWindow = (snap: Snapshot) =>
  !snap.paused && !snap.finished && snap.next != null && snap.segRemainingMs > 0 && snap.segRemainingMs <= CHANGE_WINDOW_MS;

export function pause(s: EngineState, now: number): EngineState {
  if (s.pausedAt != null) return s;
  return { ...s, pausedAt: now };
}

export function resume(s: EngineState, now: number): EngineState {
  if (s.pausedAt == null) return s;
  return { ...s, pausedAt: null, pausedMs: s.pausedMs + (now - s.pausedAt) };
}

/** Jump to the start of the next segment (or to the end on the last one). */
export function skip(s: EngineState, now: number): EngineState {
  const planMs = planElapsedMs(s, now);
  const total = totalMsOf(s);
  if (planMs >= total) return s;
  const index = indexAt(s, planMs);
  const to = s.bounds[index + 1];
  return { ...s, skips: [...s.skips, [planMs, to]] };
}

const overlap = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

export function summarize(s: EngineState, now: number): SessionSummary {
  const planMs = planElapsedMs(s, now);
  const total = totalMsOf(s);
  let standingMs = 0;
  let resistanceWeighted = 0;
  let rpmWeighted = 0;
  let riddenTotal = 0;
  let segmentsDone = 0;

  s.segments.forEach((seg, i) => {
    const a = s.bounds[i];
    const b = s.bounds[i + 1];
    let ridden = overlap(a, b, 0, planMs);
    for (const [f, t] of s.skips) ridden -= overlap(a, b, f, t);
    ridden = Math.max(0, ridden);
    if (b <= planMs) segmentsDone++;
    riddenTotal += ridden;
    if (seg.position === 'standing') standingMs += ridden;
    resistanceWeighted += seg.resistance * ridden;
    rpmWeighted += ((seg.rpm[0] + seg.rpm[1]) / 2) * ridden;
  });

  return {
    activeSec: Math.round(riddenTotal / 1000),
    plannedSec: Math.round(total / 1000),
    segmentsDone,
    segmentsTotal: s.segments.length,
    standingSec: Math.round(standingMs / 1000),
    avgResistance: riddenTotal > 0 ? Math.round((resistanceWeighted / riddenTotal) * 10) / 10 : 0,
    avgRpm: riddenTotal > 0 ? Math.round(rpmWeighted / riddenTotal) : 0,
    completed: planMs >= total,
  };
}

// ---- Cue scheduling ------------------------------------------------------------------------

export type Cue =
  | { type: 'start'; segment: Segment }
  | { type: 'announce'; next: Segment }
  | { type: 'count'; n: number }
  | { type: 'change'; segment: Segment; index: number }
  | { type: 'finish' };

export type CueTracker = { index: number; lastSec: number; announced: boolean; started: boolean; finished: boolean };

export const newCueTracker = (): CueTracker => ({ index: -1, lastSec: Infinity, announced: false, started: false, finished: false });

export type CueOptions = {
  /** Seconds before a change at which the next segment is announced (capped at half the segment). */
  announceLead: number;
  /** 3-2-1 countdown cues before each change. */
  countdown: boolean;
};

export const DEFAULT_CUE_OPTIONS: CueOptions = { announceLead: 10, countdown: true };

/** Seconds before a change at which the next segment is announced. */
export const announceAt = (segDurationSec: number, lead = DEFAULT_CUE_OPTIONS.announceLead) =>
  Math.min(lead, Math.max(4, Math.floor(segDurationSec / 2)));

/**
 * A tracker positioned at `snap` as if all earlier cues already played. Used when a session is
 * restored, so the start cue and past announcements don't replay.
 */
export function trackerAt(snap: Snapshot, opts: CueOptions = DEFAULT_CUE_OPTIONS): CueTracker {
  const sec = Math.ceil(snap.segRemainingMs / 1000);
  return {
    index: snap.index,
    lastSec: sec,
    announced: sec <= announceAt(Math.round(snap.segDurationMs / 1000), opts.announceLead),
    started: true,
    finished: snap.finished,
  };
}

/**
 * Given the previous tracker and a fresh snapshot, returns the cues to play now.
 * Works on "seconds remaining" crossings, so it's robust to irregular tick intervals.
 */
export function nextCues(t: CueTracker, snap: Snapshot, opts: CueOptions = DEFAULT_CUE_OPTIONS): { tracker: CueTracker; cues: Cue[] } {
  const cues: Cue[] = [];
  if (t.finished) return { tracker: t, cues };
  if (snap.finished) {
    return { tracker: { ...t, finished: true }, cues: [{ type: 'finish' }] };
  }
  let tracker = { ...t };
  if (!tracker.started) {
    cues.push({ type: 'start', segment: snap.segment });
    tracker = { index: snap.index, lastSec: Math.ceil(snap.segRemainingMs / 1000), announced: false, started: true, finished: false };
    return { tracker, cues };
  }
  if (snap.index !== tracker.index) {
    cues.push({ type: 'change', segment: snap.segment, index: snap.index });
    tracker = { ...tracker, index: snap.index, lastSec: Math.ceil(snap.segRemainingMs / 1000), announced: false };
    return { tracker, cues };
  }
  if (snap.paused) return { tracker, cues };

  const sec = Math.ceil(snap.segRemainingMs / 1000);
  const lead = announceAt(Math.round(snap.segDurationMs / 1000), opts.announceLead);
  if (snap.next && !tracker.announced && sec <= lead && tracker.lastSec > lead) {
    cues.push({ type: 'announce', next: snap.next });
    tracker.announced = true;
  }
  for (const n of opts.countdown ? [3, 2, 1] : []) {
    if (tracker.lastSec > n && sec <= n && sec > n - 1) cues.push({ type: 'count', n });
  }
  tracker.lastSec = sec;
  return { tracker, cues };
}
