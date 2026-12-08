import { createEngine, pause, skip, snapshot, summarize } from '../lib/engine';
import { decideRestore, rideEndAt, SILENT_GAP_MS, STALE_GAP_MS, type SavedSession } from '../lib/restore';
import type { Segment } from '../lib/types';

const seg = (id: string, seconds: number): Segment => ({ id, name: id, seconds, rpm: [80, 90], resistance: 4, position: 'seated', role: 'main' });
const T0 = 1_000_000;
const MIN = 60_000;
// a 20-minute ride
const engine = createEngine([seg('a', 600), seg('b', 600)], T0);
const saved = (lastSeenAt: number, e = engine): SavedSession => ({ planId: 'p', planName: 'P', engine: e, lastSeenAt });

describe('rideEndAt', () => {
  it('accounts for pauses and skips', () => {
    expect(rideEndAt(engine)).toBe(T0 + 20 * MIN);
    expect(rideEndAt(pause(engine, T0))).toBeNull();
    expect(rideEndAt({ ...engine, pausedMs: MIN })).toBe(T0 + 21 * MIN);
    expect(rideEndAt(skip(engine, T0 + MIN))).toBe(T0 + 11 * MIN);
  });
});

describe('decideRestore', () => {
  it('resumes silently after a short gap', () => {
    const d = decideRestore(saved(T0 + 5 * MIN), T0 + 5 * MIN + SILENT_GAP_MS - 1);
    expect(d).toEqual({ kind: 'resume', engine });
  });

  it('finalizes at the planned end when the ride finished during a short gap', () => {
    expect(decideRestore(saved(T0 + 19.5 * MIN), T0 + 20.5 * MIN)).toEqual({ kind: 'finalize', at: T0 + 20 * MIN });
  });

  it('finalizes when the ride was already over at the last heartbeat', () => {
    expect(decideRestore(saved(T0 + 25 * MIN), T0 + 60 * MIN)).toEqual({ kind: 'finalize', at: T0 + 20 * MIN });
  });

  it('asks after a longer gap, with the gap counted as a pause on resume', () => {
    const d = decideRestore(saved(T0 + 5 * MIN), T0 + 15 * MIN);
    expect(d.kind).toBe('ask');
    if (d.kind !== 'ask') return;
    expect(d.gapMs).toBe(10 * MIN);
    expect(d.endAt).toBe(T0 + 5 * MIN);
    // resuming picks up at 5:00 of plan time, not 15:00
    expect(snapshot(d.resumeEngine, T0 + 15 * MIN).planElapsedMs).toBe(5 * MIN);
    expect(snapshot(d.resumeEngine, T0 + 15 * MIN).paused).toBe(false);
    // ending saves only what was observed
    expect(summarize(engine, d.endAt).activeSec).toBe(300);
  });

  it('saves a stale ride as it was', () => {
    expect(decideRestore(saved(T0 + 5 * MIN), T0 + 5 * MIN + STALE_GAP_MS + 1)).toEqual({ kind: 'finalize', at: T0 + 5 * MIN });
  });

  it('keeps a paused ride paused, unless stale', () => {
    const p = pause(engine, T0 + 3 * MIN);
    expect(decideRestore(saved(T0 + 4 * MIN, p), T0 + 60 * MIN)).toEqual({ kind: 'resume', engine: p });
    expect(decideRestore(saved(T0 + 4 * MIN, p), T0 + 4 * MIN + STALE_GAP_MS + 1)).toEqual({ kind: 'finalize', at: T0 + 3 * MIN });
  });
});
