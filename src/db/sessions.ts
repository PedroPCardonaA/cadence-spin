import { getDb } from './index';
import type { SessionRow } from '../lib/stats';

type DbRow = {
  id: number;
  plan_id: string;
  plan_name: string;
  started_at: number;
  ended_at: number;
  planned_sec: number;
  active_sec: number;
  completed: number;
  segments_done: number;
  segments_total: number;
  standing_sec: number;
  avg_resistance: number;
  avg_rpm: number;
  effort: number | null;
  cue_mode: string;
};

const toRow = (r: DbRow): SessionRow => ({
  id: r.id,
  planId: r.plan_id,
  planName: r.plan_name,
  startedAt: r.started_at,
  endedAt: r.ended_at,
  plannedSec: r.planned_sec,
  activeSec: r.active_sec,
  completed: !!r.completed,
  segmentsDone: r.segments_done,
  segmentsTotal: r.segments_total,
  standingSec: r.standing_sec,
  avgResistance: r.avg_resistance,
  avgRpm: r.avg_rpm,
  effort: r.effort,
  cueMode: r.cue_mode,
});

// Tiny change-notification so the History tab refreshes after a ride is saved/edited/deleted.
const listeners = new Set<() => void>();
export const onSessionsChanged = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};
const emit = () => listeners.forEach((l) => l());

function insertRow(s: Omit<SessionRow, 'id'>): number {
  const res = getDb().runSync(
    `INSERT INTO sessions (plan_id, plan_name, started_at, ended_at, planned_sec, active_sec, completed,
      segments_done, segments_total, standing_sec, avg_resistance, avg_rpm, effort, cue_mode)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    s.planId,
    s.planName,
    s.startedAt,
    s.endedAt,
    s.plannedSec,
    s.activeSec,
    s.completed ? 1 : 0,
    s.segmentsDone,
    s.segmentsTotal,
    s.standingSec,
    s.avgResistance,
    s.avgRpm,
    s.effort,
    s.cueMode,
  );
  return res.lastInsertRowId;
}

export function insertSession(s: Omit<SessionRow, 'id'>): number {
  const id = insertRow(s);
  emit();
  return id;
}

/** Inserts many rides in one transaction (used by backup import). */
export function insertSessions(rows: Omit<SessionRow, 'id'>[]) {
  if (rows.length === 0) return;
  getDb().withTransactionSync(() => rows.forEach(insertRow));
  emit();
}

export function deleteAllSessions() {
  getDb().runSync('DELETE FROM sessions');
  emit();
}

export function setEffort(id: number, effort: number | null) {
  getDb().runSync('UPDATE sessions SET effort = ? WHERE id = ?', effort, id);
  emit();
}

export function deleteSession(id: number) {
  getDb().runSync('DELETE FROM sessions WHERE id = ?', id);
  emit();
}

export function getSession(id: number): SessionRow | null {
  const r = getDb().getFirstSync<DbRow>('SELECT * FROM sessions WHERE id = ?', id);
  return r ? toRow(r) : null;
}

export function listSessions(limit = 1000, offset = 0): SessionRow[] {
  return getDb()
    .getAllSync<DbRow>('SELECT * FROM sessions ORDER BY started_at DESC LIMIT ? OFFSET ?', limit, offset)
    .map(toRow);
}
