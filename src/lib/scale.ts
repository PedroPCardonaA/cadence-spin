import type { Plan, Segment } from './types';

export const STEP = 15; // seconds
const MIN_SEGMENT = 15;
const MAX_FIXED_SHARE = 0.35; // warm-up + cool-down may take at most 35% of the session

const roundStep = (sec: number) => Math.max(MIN_SEGMENT, Math.round(sec / STEP) * STEP);

export const totalSeconds = (segments: Segment[]) => segments.reduce((a, s) => a + s.seconds, 0);

/**
 * Adjust segment lengths in 15 s steps until they sum exactly to `target`.
 * Adds to (or takes from) the longest segments first so short efforts like sprints keep their length.
 */
function fixRounding(segments: Segment[], target: number): Segment[] {
  const out = segments.map((s) => ({ ...s }));
  let diff = target - totalSeconds(out);
  let guard = 10_000;
  while (diff !== 0 && guard-- > 0) {
    const order = out
      .map((s, i) => ({ i, sec: s.seconds }))
      .filter(({ sec }) => diff > 0 || sec - STEP >= MIN_SEGMENT)
      .sort((a, b) => b.sec - a.sec);
    if (order.length === 0) break;
    // Spread the change over the longest segments, one step each.
    for (const { i } of order) {
      if (diff === 0) break;
      const delta = diff > 0 ? STEP : -STEP;
      if (out[i].seconds + delta < MIN_SEGMENT) continue;
      out[i].seconds += delta;
      diff -= delta;
    }
  }
  return out;
}

/**
 * Scale a plan to a session length.
 * - Warm-up and cool-down keep their length (shrunk proportionally if they would exceed 35%).
 * - The main block is repeated as many times as fits best, then stretched/compressed to fill.
 * - Everything is rounded to 15 s and the total matches `minutes` exactly.
 */
export function scalePlan(plan: Pick<Plan, 'segments'>, minutes: number): Segment[] {
  const target = Math.max(1, Math.round((minutes * 60) / STEP)) * STEP;
  const segs = plan.segments.filter((s) => s.seconds > 0);
  if (segs.length === 0) return [];

  const warm = segs.filter((s) => s.role === 'warmup');
  const cool = segs.filter((s) => s.role === 'cooldown');
  let main = segs.filter((s) => s.role === 'main');

  // A plan made only of warm-up/cool-down: just stretch everything.
  if (main.length === 0) {
    const f = target / totalSeconds(segs);
    return fixRounding(
      segs.map((s, i) => ({ ...s, id: `${s.id}-${i}`, seconds: roundStep(s.seconds * f) })),
      target,
    );
  }

  let fixed = [...warm, ...cool];
  const fixedTotal = totalSeconds(fixed);
  const maxFixed = target * MAX_FIXED_SHARE;
  if (fixedTotal > maxFixed) {
    const f = maxFixed / fixedTotal;
    fixed = fixed.map((s) => ({ ...s, seconds: roundStep(s.seconds * f) }));
  }
  const scaledWarm = fixed.slice(0, warm.length);
  const scaledCool = fixed.slice(warm.length);

  const mainTarget = target - totalSeconds(fixed);
  const mainBase = totalSeconds(main);
  // A single-segment main block (e.g. a steady ride) stretches instead of repeating, so it stays
  // one continuous effort without fake segment changes.
  const reps = main.length === 1 ? 1 : Math.max(1, Math.round(mainTarget / mainBase));
  const factor = mainTarget / (reps * mainBase);

  const repeated: Segment[] = [];
  for (let r = 0; r < reps; r++) {
    for (const seg of main) {
      repeated.push({ ...seg, id: `${seg.id}-${r}`, seconds: roundStep(seg.seconds * factor) });
    }
  }
  main = fixRounding(repeated, mainTarget);

  return [
    ...scaledWarm.map((s, i) => ({ ...s, id: `${s.id}-w${i}` })),
    ...main,
    ...scaledCool.map((s, i) => ({ ...s, id: `${s.id}-c${i}` })),
  ];
}

export function formatClock(totalSec: number): string {
  const sec = Math.max(0, Math.ceil(totalSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
}

export function formatDuration(totalSec: number): string {
  const m = Math.round(totalSec / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}
