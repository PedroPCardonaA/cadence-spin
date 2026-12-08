import { STEP } from './scale';
import type { Plan, Position, Segment } from './types';

export const RANDOM_PLAN_ID = 'random';

/** Small seeded PRNG (mulberry32): the same seed always gives the same ride. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Effort = {
  name: string;
  /** Duration range in seconds (multiples of STEP) */
  sec: [number, number];
  rpm: [number, number];
  resistance: [number, number];
  position: Position;
  /** Hard efforts are always followed by a recovery. */
  hard?: boolean;
  weight: number;
};

const EFFORTS: Effort[] = [
  { name: 'Steady', sec: [120, 300], rpm: [85, 95], resistance: [4, 5], position: 'seated', weight: 3 },
  { name: 'Tempo', sec: [120, 240], rpm: [90, 100], resistance: [5, 6], position: 'seated', weight: 3 },
  { name: 'Seated climb', sec: [90, 180], rpm: [65, 75], resistance: [6, 7], position: 'seated', weight: 3 },
  { name: 'Standing climb', sec: [45, 120], rpm: [60, 70], resistance: [7, 9], position: 'standing', hard: true, weight: 2 },
  { name: 'Sprint', sec: [15, 45], rpm: [105, 120], resistance: [5, 7], position: 'seated', hard: true, weight: 2 },
  { name: 'Power', sec: [30, 60], rpm: [70, 80], resistance: [8, 9], position: 'standing', hard: true, weight: 2 },
  { name: 'Spin-up', sec: [60, 90], rpm: [100, 110], resistance: [3, 4], position: 'seated', weight: 1 },
];
const RECOVER = { name: 'Recover', sec: [60, 120] as [number, number], rpm: [80, 90] as [number, number], resistance: 3 };

/** Plan-card stand-in for the random ride (the real segments are generated per length and seed). */
export const RANDOM_PLAN: Plan = {
  id: RANDOM_PLAN_ID,
  name: 'Random ride',
  description: 'A fresh mix of climbs, sprints and tempo every time. Shuffle until you like it.',
  isPreset: true,
  segments: randomSegments(1, 30),
};

/**
 * Builds a ride of exactly `minutes`: a warm-up, a random sequence of efforts (never the same
 * effort twice in a row, a recovery after every hard one) and a cool-down.
 */
export function randomSegments(seed: number, minutes: number): Segment[] {
  const r = rng(seed);
  const between = (lo: number, hi: number) => lo + Math.floor(r() * ((hi - lo) / STEP + 1)) * STEP;
  const int = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
  const target = Math.max(4, Math.round((minutes * 60) / STEP)) * STEP;

  const warm = Math.min(300, Math.max(STEP * 4, Math.round((target * 0.12) / STEP) * STEP));
  const cool = Math.min(240, Math.max(STEP * 4, Math.round((target * 0.1) / STEP) * STEP));
  const segs: Segment[] = [{ id: 'wu', name: 'Warm-up', seconds: warm, rpm: [80, 90], resistance: 3, position: 'seated', role: 'warmup' }];
  let left = target - warm - cool;
  let prev = '';
  let n = 0;
  const used = new Map<string, number>();
  const push = (name: string, seconds: number, rpm: [number, number], resistance: number, position: Position) => {
    segs.push({ id: `r${n++}`, name, seconds, rpm, resistance, position, role: 'main' });
    left -= seconds;
    prev = name;
  };

  while (left >= 60) {
    const options = EFFORTS.filter((e) => e.name !== prev && e.sec[0] <= left);
    if (options.length === 0) break;
    // Efforts already used are less likely, for more variety.
    const weight = (e: Effort) => e.weight / (1 + 1.5 * (used.get(e.name) ?? 0));
    let pick = r() * options.reduce((a, e) => a + weight(e), 0);
    const e = options.find((o) => (pick -= weight(o)) < 0) ?? options[options.length - 1];
    used.set(e.name, (used.get(e.name) ?? 0) + 1);
    const sec = Math.min(left, between(e.sec[0], e.sec[1]));
    push(e.name, sec, e.rpm, int(e.resistance[0], e.resistance[1]), e.position);
    if (e.hard && left >= 60) push(RECOVER.name, Math.min(left, between(RECOVER.sec[0], RECOVER.sec[1])), RECOVER.rpm, RECOVER.resistance, 'seated');
  }
  // Leftover seconds go to the last easy segment, so a sprint is never stretched.
  if (left > 0) {
    const hard = new Set(EFFORTS.filter((e) => e.hard).map((e) => e.name));
    const idx = segs.map((sg) => !hard.has(sg.name)).lastIndexOf(true);
    segs[idx].seconds += left;
  }

  segs.push({ id: 'cd', name: 'Cool-down', seconds: cool, rpm: [70, 80], resistance: 2, position: 'seated', role: 'cooldown' });
  return segs;
}

export const newSeed = () => Math.floor(Math.random() * 2 ** 31);
