import { dailyMinutes, planBreakdown, startOfWeek, streaks, totals, weeklyMinutes, type SessionRow } from '../lib/stats';

const day = (y: number, m: number, d: number, h = 18) => new Date(y, m - 1, d, h).getTime();
let nextId = 1;
const row = (startedAt: number, activeSec = 1800, planName = 'HIIT', effort: number | null = null): SessionRow => ({
  id: nextId++,
  planId: 'p',
  planName,
  startedAt,
  endedAt: startedAt + activeSec * 1000,
  plannedSec: activeSec,
  activeSec,
  completed: true,
  segmentsDone: 1,
  segmentsTotal: 1,
  standingSec: 0,
  avgResistance: 5,
  avgRpm: 90,
  effort,
  cueMode: 'voice',
});

describe('stats', () => {
  const now = day(2026, 12, 9, 12); // Wednesday

  it('weeks start on Monday', () => {
    expect(new Date(startOfWeek(now)).getDay()).toBe(1);
    expect(new Date(startOfWeek(now)).getDate()).toBe(7);
  });

  it('buckets minutes per week', () => {
    const rows = [row(day(2026, 12, 8)), row(day(2026, 12, 9)), row(day(2026, 12, 1), 600)];
    const w = weeklyMinutes(rows, now, 4);
    expect(w).toHaveLength(4);
    expect(w[3]).toMatchObject({ minutes: 60, count: 2 });
    expect(w[2]).toMatchObject({ minutes: 10, count: 1 });
    expect(w[0].minutes).toBe(0);
  });

  it('buckets minutes per day', () => {
    const d = dailyMinutes([row(day(2026, 12, 9, 7)), row(day(2026, 12, 9, 19))], now, 7);
    expect(d).toHaveLength(7);
    expect(d[6]).toMatchObject({ minutes: 60, count: 2 });
  });

  it('computes current and best streaks', () => {
    const rows = [
      row(day(2026, 11, 20)),
      row(day(2026, 11, 21)),
      row(day(2026, 11, 22)),
      row(day(2026, 11, 23)), // best = 4
      row(day(2026, 12, 7)),
      row(day(2026, 12, 8)), // yesterday → current 2
    ];
    expect(streaks(rows, now)).toEqual({ current: 2, best: 4 });
    expect(streaks([row(day(2026, 12, 5))], now)).toEqual({ current: 0, best: 1 });
    expect(streaks([], now)).toEqual({ current: 0, best: 0 });
  });

  it('handles streaks across DST changes', () => {
    const rows = [row(day(2026, 3, 28)), row(day(2026, 3, 29)), row(day(2026, 3, 30))];
    expect(streaks(rows, day(2026, 3, 30)).best).toBe(3);
  });

  it('totals and breakdown', () => {
    const rows = [row(now, 3600, 'HIIT', 4), row(now, 1800, 'Hills', 2), row(now, 1800, 'HIIT')];
    expect(totals(rows)).toEqual({ sessions: 3, minutes: 120, hours: 2, longestMin: 60, avgEffort: 3 });
    expect(planBreakdown(rows)[0]).toEqual({ name: 'HIIT', count: 2, minutes: 90 });
  });
});
