import type { Segment } from './types';

export type HrZone = { zone: 1 | 2 | 3 | 4 | 5; pct: [number, number] };

const BANDS: Record<HrZone['zone'], [number, number]> = {
  1: [50, 60],
  2: [60, 70],
  3: [70, 80],
  4: [80, 90],
  5: [90, 100],
};

/**
 * Expected heart-rate zone for a segment, estimated from its effort: resistance sets the base
 * zone (two resistance steps per zone) and very high cadence (sprints) adds one.
 */
export function hrZone(seg: Pick<Segment, 'resistance' | 'rpm'>): HrZone {
  const cadence = (seg.rpm[0] + seg.rpm[1]) / 2;
  const raw = Math.ceil(seg.resistance / 2) + (cadence >= 105 ? 1 : 0);
  const zone = Math.min(5, Math.max(1, raw)) as HrZone['zone'];
  return { zone, pct: BANDS[zone] };
}

export type PlanEffort = 'Easy' | 'Moderate' | 'Hard';

/** Rough difficulty of a plan from its hardest main block (warm-up and cool-down ignored). */
export function planEffort(segments: Pick<Segment, 'resistance' | 'role'>[]): PlanEffort {
  const main = segments.filter((s) => s.role === 'main');
  const peak = Math.max(0, ...(main.length ? main : segments).map((s) => s.resistance));
  return peak >= 8 ? 'Hard' : peak >= 6 ? 'Moderate' : 'Easy';
}
