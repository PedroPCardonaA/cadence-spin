import { getDb } from './index';
import { PRESETS } from '../data/presets';
import { RANDOM_PLAN, RANDOM_PLAN_ID } from '../lib/random';
import type { Plan, Segment } from '../lib/types';

type DbPlan = { id: string; name: string; description: string; segments_json: string; created_at: number; updated_at: number };

const listeners = new Set<() => void>();
export const onPlansChanged = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};
const emit = () => listeners.forEach((l) => l());

const toPlan = (r: DbPlan): Plan => ({
  id: r.id,
  name: r.name,
  description: r.description,
  segments: JSON.parse(r.segments_json) as Segment[],
  isPreset: false,
});

export function listCustomPlans(): Plan[] {
  return getDb().getAllSync<DbPlan>('SELECT * FROM plans ORDER BY updated_at DESC').map(toPlan);
}

export function getPlan(id: string): Plan | null {
  if (id === RANDOM_PLAN_ID) return RANDOM_PLAN;
  const preset = PRESETS.find((p) => p.id === id);
  if (preset) return preset;
  const r = getDb().getFirstSync<DbPlan>('SELECT * FROM plans WHERE id = ?', id);
  return r ? toPlan(r) : null;
}

export function savePlan(plan: Plan) {
  const now = Date.now();
  getDb().runSync(
    `INSERT INTO plans (id, name, description, segments_json, is_preset, created_at, updated_at)
     VALUES (?, ?, ?, ?, 0, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, description = excluded.description,
       segments_json = excluded.segments_json, updated_at = excluded.updated_at`,
    plan.id,
    plan.name,
    plan.description,
    JSON.stringify(plan.segments),
    now,
    now,
  );
  emit();
}

export function deletePlan(id: string) {
  getDb().runSync('DELETE FROM plans WHERE id = ?', id);
  emit();
}
