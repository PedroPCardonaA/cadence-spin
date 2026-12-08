import { pause, resume, type EngineState } from './engine';

/** What's persisted while a ride runs, so it survives the app being killed. */
export type SavedSession = {
  planId: string;
  planName: string;
  engine: EngineState;
  /** Last time the app was known to be alive (heartbeat while riding). */
  lastSeenAt: number;
};

export type RestoreDecision =
  /** Save the ride to history as it stood at `at`. */
  | { kind: 'finalize'; at: number }
  /** Carry on as if nothing happened. */
  | { kind: 'resume'; engine: EngineState }
  /** Gone for a while: let the rider choose. `resumeEngine` counts the gap as a pause. */
  | { kind: 'ask'; gapMs: number; resumeEngine: EngineState; endAt: number };

/** Gaps shorter than this (e.g. One UI killing the app briefly) resume without asking. */
export const SILENT_GAP_MS = 2 * 60_000;
/** After this long the ride is saved as it was; nobody resumes a ride from yesterday. */
export const STALE_GAP_MS = 6 * 60 * 60_000;

/** Wall-clock time at which the ride ends if it keeps running (null while paused). */
export function rideEndAt(e: EngineState): number | null {
  if (e.pausedAt != null) return null;
  const total = e.bounds[e.bounds.length - 1];
  const skipped = e.skips.reduce((a, [f, t]) => a + (t - f), 0);
  return e.startedAt + e.pausedMs + Math.max(0, total - skipped);
}

export function decideRestore(saved: SavedSession, now: number): RestoreDecision {
  const { engine, lastSeenAt } = saved;
  const gap = Math.max(0, now - lastSeenAt);

  if (engine.pausedAt != null) {
    // A paused ride loses nothing while the app is gone.
    return gap > STALE_GAP_MS ? { kind: 'finalize', at: engine.pausedAt } : { kind: 'resume', engine };
  }

  const end = rideEndAt(engine)!;
  if (end <= lastSeenAt) return { kind: 'finalize', at: end };
  if (gap <= SILENT_GAP_MS) return end <= now ? { kind: 'finalize', at: end } : { kind: 'resume', engine };
  if (gap > STALE_GAP_MS) return { kind: 'finalize', at: lastSeenAt };
  return { kind: 'ask', gapMs: gap, resumeEngine: resume(pause(engine, lastSeenAt), now), endAt: lastSeenAt };
}
