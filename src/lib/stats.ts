/** Pure statistics over saved session rows (kept free of SQLite so it can be unit-tested). */
export type SessionRow = {
  id: number;
  planId: string;
  planName: string;
  startedAt: number; // epoch ms
  endedAt: number;
  plannedSec: number;
  activeSec: number;
  completed: boolean;
  segmentsDone: number;
  segmentsTotal: number;
  standingSec: number;
  avgResistance: number;
  avgRpm: number;
  effort: number | null;
  cueMode: string;
};

const DAY = 86_400_000;

export function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Monday 00:00 local of the week containing `ms`. */
export function startOfWeek(ms: number): number {
  const d = new Date(startOfDay(ms));
  const dow = (d.getDay() + 6) % 7; // Mon=0
  d.setDate(d.getDate() - dow);
  return d.getTime();
}

const addDays = (ms: number, n: number) => {
  const d = new Date(ms);
  d.setDate(d.getDate() + n);
  return d.getTime();
};

export type Bucket = { start: number; minutes: number; count: number };

export function weeklyMinutes(rows: SessionRow[], now: number, weeks = 12): Bucket[] {
  const thisWeek = startOfWeek(now);
  const buckets: Bucket[] = [];
  for (let i = weeks - 1; i >= 0; i--) buckets.push({ start: addDays(thisWeek, -7 * i), minutes: 0, count: 0 });
  for (const r of rows) {
    const ws = startOfWeek(r.startedAt);
    const b = buckets.find((x) => x.start === ws);
    if (b) {
      b.minutes += r.activeSec / 60;
      b.count++;
    }
  }
  buckets.forEach((b) => (b.minutes = Math.round(b.minutes)));
  return buckets;
}

export function dailyMinutes(rows: SessionRow[], now: number, days = 30): Bucket[] {
  const today = startOfDay(now);
  const buckets: Bucket[] = [];
  for (let i = days - 1; i >= 0; i--) buckets.push({ start: addDays(today, -i), minutes: 0, count: 0 });
  const byDay = new Map(buckets.map((b) => [b.start, b]));
  for (const r of rows) {
    const b = byDay.get(startOfDay(r.startedAt));
    if (b) {
      b.minutes += r.activeSec / 60;
      b.count++;
    }
  }
  buckets.forEach((b) => (b.minutes = Math.round(b.minutes)));
  return buckets;
}

/** Consecutive days with at least one ride. The current streak survives until the end of today. */
export function streaks(rows: SessionRow[], now: number): { current: number; best: number } {
  const days = Array.from(new Set(rows.map((r) => startOfDay(r.startedAt)))).sort((a, b) => a - b);
  if (days.length === 0) return { current: 0, best: 0 };
  let best = 1;
  let run = 1;
  for (let i = 1; i < days.length; i++) {
    // Compare calendar days (robust to DST: 23/25 h days).
    run = Math.round((days[i] - days[i - 1]) / DAY) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  const today = startOfDay(now);
  const last = days[days.length - 1];
  const gap = Math.round((today - last) / DAY);
  const current = gap <= 1 ? run : 0;
  return { current, best };
}

export function planBreakdown(rows: SessionRow[]): { name: string; count: number; minutes: number }[] {
  const m = new Map<string, { name: string; count: number; minutes: number }>();
  for (const r of rows) {
    const e = m.get(r.planName) ?? { name: r.planName, count: 0, minutes: 0 };
    e.count++;
    e.minutes += r.activeSec / 60;
    m.set(r.planName, e);
  }
  return [...m.values()]
    .map((e) => ({ ...e, minutes: Math.round(e.minutes) }))
    .sort((a, b) => b.minutes - a.minutes);
}

export function totals(rows: SessionRow[]) {
  const sec = rows.reduce((a, r) => a + r.activeSec, 0);
  const rated = rows.filter((r) => r.effort != null);
  return {
    sessions: rows.length,
    minutes: Math.round(sec / 60),
    hours: Math.round((sec / 3600) * 10) / 10,
    longestMin: Math.round(Math.max(0, ...rows.map((r) => r.activeSec)) / 60),
    avgEffort: rated.length ? Math.round((rated.reduce((a, r) => a + (r.effort ?? 0), 0) / rated.length) * 10) / 10 : null,
  };
}

/** Average resistance of the last `n` sessions, oldest first. */
export function resistanceTrend(rows: SessionRow[], n = 20): number[] {
  return [...rows]
    .sort((a, b) => a.startedAt - b.startedAt)
    .slice(-n)
    .map((r) => r.avgResistance);
}

export function groupByMonth(rows: SessionRow[]): { key: string; title: string; rows: SessionRow[] }[] {
  const groups = new Map<string, { key: string; title: string; rows: SessionRow[] }>();
  for (const r of [...rows].sort((a, b) => b.startedAt - a.startedAt)) {
    const d = new Date(r.startedAt);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    if (!groups.has(key)) {
      groups.set(key, { key, title: d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }), rows: [] });
    }
    groups.get(key)!.rows.push(r);
  }
  return [...groups.values()];
}
