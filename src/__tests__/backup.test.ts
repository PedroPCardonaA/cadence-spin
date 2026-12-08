import { buildBackup, mergeKey, newSessions, parseBackup, toCsv } from '../lib/backup';
import type { SessionRow } from '../lib/stats';
import type { Plan } from '../lib/types';

const row = (id: number, startedAt: number, planName = 'HIIT', extra: Partial<SessionRow> = {}): SessionRow => ({
  id,
  planId: 'hiit',
  planName,
  startedAt,
  endedAt: startedAt + 1_800_000,
  plannedSec: 1800,
  activeSec: 1740,
  completed: true,
  segmentsDone: 14,
  segmentsTotal: 14,
  standingSec: 300,
  avgResistance: 5.4,
  avgRpm: 92,
  effort: 4,
  cueMode: 'voice',
  ...extra,
});

const plan: Plan = {
  id: 'p1',
  name: 'My plan',
  description: '',
  isPreset: false,
  segments: [{ id: 's1', name: 'Climb', seconds: 120, rpm: [60, 70], resistance: 8, position: 'standing', role: 'main' }],
};
const preset: Plan = { ...plan, id: 'endurance', isPreset: true };

describe('backup', () => {
  it('round-trips sessions and custom plans (presets are not exported)', () => {
    const b = buildBackup([row(1, 1000), row(2, 2000, 'Hills', { effort: null })], [plan, preset], 99);
    expect(b.plans).toEqual([plan]);
    expect(b.sessions[0]).not.toHaveProperty('id');
    const parsed = parseBackup(JSON.stringify(b));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.skipped).toBe(0);
    expect(parsed.backup.sessions).toEqual(b.sessions);
    expect(parsed.backup.plans).toEqual([plan]);
  });

  it('rejects files that are not Cadence backups', () => {
    expect(parseBackup('not json').ok).toBe(false);
    expect(parseBackup('{"foo":1}').ok).toBe(false);
    expect(parseBackup(JSON.stringify({ app: 'cadence', version: 99, sessions: [] })).ok).toBe(false);
  });

  it('skips malformed rows instead of failing', () => {
    const json = JSON.stringify({ app: 'cadence', version: 1, sessions: [row(1, 1000), { planName: 'x' }], plans: [{ id: 'bad', name: 'Bad', segments: [] }] });
    const r = parseBackup(json);
    expect(r.ok && r.skipped).toBe(2);
    expect(r.ok && r.backup.sessions).toHaveLength(1);
  });

  it('skips rides that already exist or repeat', () => {
    const existing = [row(1, 1000)];
    const incoming = buildBackup([row(9, 1000), row(10, 2000), row(11, 2000), row(12, 1000, 'Hills')], [], 0).sessions;
    expect(newSessions(incoming, existing).map(mergeKey)).toEqual(['2000|HIIT', '1000|Hills']);
  });

  it('writes CSV with escaping, oldest first', () => {
    const csv = toCsv([row(2, new Date(2026, 11, 8, 9, 5).getTime(), 'Hills, "steep"', { effort: null }), row(1, new Date(2026, 11, 1, 18, 30).getTime())]);
    const lines = csv.trim().split('\n');
    expect(lines[0]).toBe('date,plan,minutes,planned_minutes,completed,segments,standing_minutes,avg_resistance,avg_rpm,effort');
    expect(lines[1]).toBe('2026-12-01 18:30,HIIT,29.0,30.0,yes,14/14,5.0,5.4,92,4');
    expect(lines[2]).toBe('2026-12-08 09:05,"Hills, ""steep""",29.0,30.0,yes,14/14,5.0,5.4,92,');
  });
});
