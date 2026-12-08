import type { SessionRow } from './stats';
import type { Plan, Segment } from './types';

export const BACKUP_VERSION = 1;

export type BackupSession = Omit<SessionRow, 'id'>;
export type Backup = {
  app: 'cadence';
  version: number;
  exportedAt: number;
  sessions: BackupSession[];
  plans: Plan[];
};

export function buildBackup(sessions: SessionRow[], plans: Plan[], now: number): Backup {
  return {
    app: 'cadence',
    version: BACKUP_VERSION,
    exportedAt: now,
    sessions: sessions.map(({ id: _id, ...rest }) => rest),
    plans: plans.filter((p) => !p.isPreset),
  };
}

/** Rides are identified across devices by start time + plan name. */
export const mergeKey = (s: Pick<SessionRow, 'startedAt' | 'planName'>) => `${s.startedAt}|${s.planName}`;

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';

function parseSession(v: any): BackupSession | null {
  if (!v || typeof v !== 'object') return null;
  const nums = ['startedAt', 'endedAt', 'plannedSec', 'activeSec', 'segmentsDone', 'segmentsTotal', 'standingSec', 'avgResistance', 'avgRpm'] as const;
  if (!isStr(v.planId) || !isStr(v.planName) || !nums.every((k) => isNum(v[k]))) return null;
  const effort = isNum(v.effort) && v.effort >= 1 && v.effort <= 5 ? Math.round(v.effort) : null;
  return {
    planId: v.planId,
    planName: v.planName,
    startedAt: v.startedAt,
    endedAt: v.endedAt,
    plannedSec: v.plannedSec,
    activeSec: v.activeSec,
    completed: !!v.completed,
    segmentsDone: v.segmentsDone,
    segmentsTotal: v.segmentsTotal,
    standingSec: v.standingSec,
    avgResistance: v.avgResistance,
    avgRpm: v.avgRpm,
    effort,
    cueMode: v.cueMode === 'quiet' ? 'quiet' : 'voice',
  };
}

function parseSegment(v: any): Segment | null {
  if (!v || !isStr(v.id) || !isStr(v.name) || !isNum(v.seconds) || v.seconds <= 0 || !isNum(v.resistance)) return null;
  if (!Array.isArray(v.rpm) || v.rpm.length !== 2 || !v.rpm.every(isNum)) return null;
  return {
    id: v.id,
    name: v.name,
    seconds: v.seconds,
    rpm: [v.rpm[0], v.rpm[1]],
    resistance: v.resistance,
    position: v.position === 'standing' ? 'standing' : 'seated',
    role: v.role === 'warmup' || v.role === 'cooldown' ? v.role : 'main',
  };
}

function parsePlan(v: any): Plan | null {
  if (!v || !isStr(v.id) || !isStr(v.name) || !Array.isArray(v.segments)) return null;
  const segments = v.segments.map(parseSegment);
  if (segments.length === 0 || segments.some((s: Segment | null) => s == null)) return null;
  return { id: v.id, name: v.name, description: isStr(v.description) ? v.description : '', segments, isPreset: false };
}

export type ParseResult = { ok: true; backup: Backup; skipped: number } | { ok: false; error: string };

/** Validates a backup file. Malformed rows are skipped (and counted) rather than failing the import. */
export function parseBackup(json: string): ParseResult {
  let raw: any;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: 'This file isn’t valid JSON.' };
  }
  if (!raw || raw.app !== 'cadence' || !Array.isArray(raw.sessions)) return { ok: false, error: 'This isn’t a Cadence backup.' };
  if (isNum(raw.version) && raw.version > BACKUP_VERSION) return { ok: false, error: 'This backup is from a newer version of Cadence.' };
  const sessions = raw.sessions.map(parseSession);
  const plans = (Array.isArray(raw.plans) ? raw.plans : []).map(parsePlan);
  const skipped = [...sessions, ...plans].filter((x) => x == null).length;
  return {
    ok: true,
    skipped,
    backup: {
      app: 'cadence',
      version: isNum(raw.version) ? raw.version : BACKUP_VERSION,
      exportedAt: isNum(raw.exportedAt) ? raw.exportedAt : 0,
      sessions: sessions.filter((s: BackupSession | null): s is BackupSession => s != null),
      plans: plans.filter((p: Plan | null): p is Plan => p != null),
    },
  };
}

/** Sessions in `incoming` that aren't already in `existing`, deduplicated among themselves too. */
export function newSessions(incoming: BackupSession[], existing: Pick<SessionRow, 'startedAt' | 'planName'>[]): BackupSession[] {
  const seen = new Set(existing.map(mergeKey));
  return incoming.filter((s) => {
    const k = mergeKey(s);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const pad = (n: number) => String(n).padStart(2, '0');
const localStamp = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(sessions: Pick<SessionRow, 'startedAt' | 'planName' | 'activeSec' | 'plannedSec' | 'completed' | 'segmentsDone' | 'segmentsTotal' | 'standingSec' | 'avgResistance' | 'avgRpm' | 'effort'>[]): string {
  const header = ['date', 'plan', 'minutes', 'planned_minutes', 'completed', 'segments', 'standing_minutes', 'avg_resistance', 'avg_rpm', 'effort'];
  const rows = [...sessions]
    .sort((a, b) => a.startedAt - b.startedAt)
    .map((s) =>
      [
        localStamp(s.startedAt),
        s.planName,
        (s.activeSec / 60).toFixed(1),
        (s.plannedSec / 60).toFixed(1),
        s.completed ? 'yes' : 'no',
        `${s.segmentsDone}/${s.segmentsTotal}`,
        (s.standingSec / 60).toFixed(1),
        s.avgResistance,
        s.avgRpm,
        s.effort ?? '',
      ]
        .map(csvCell)
        .join(','),
    );
  return [header.join(','), ...rows].join('\n') + '\n';
}
