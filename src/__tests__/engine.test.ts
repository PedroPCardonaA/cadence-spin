import { createEngine, isChangeWindow, newCueTracker, nextCues, pause, resume, skip, snapshot, summarize, trackerAt, type Cue, type CueOptions } from '../lib/engine';
import type { Segment } from '../lib/types';

const seg = (id: string, seconds: number, resistance: number, position: 'seated' | 'standing' = 'seated', rpm: [number, number] = [80, 90]): Segment => ({
  id,
  name: id,
  seconds,
  rpm,
  resistance,
  position,
  role: 'main',
});

const segs = [seg('a', 60, 2), seg('b', 30, 8, 'standing', [100, 110]), seg('c', 90, 4)];
const T0 = 1_000_000;

describe('engine', () => {
  it('finds segments by elapsed time', () => {
    const e = createEngine(segs, T0);
    expect(snapshot(e, T0).index).toBe(0);
    expect(snapshot(e, T0 + 59_999).index).toBe(0);
    expect(snapshot(e, T0 + 60_000).index).toBe(1);
    expect(snapshot(e, T0 + 60_000).segRemainingMs).toBe(30_000);
    expect(snapshot(e, T0 + 100_000).index).toBe(2);
    const end = snapshot(e, T0 + 180_000);
    expect(end.finished).toBe(true);
    expect(end.totalRemainingMs).toBe(0);
  });

  it('pauses and resumes', () => {
    let e = createEngine(segs, T0);
    e = pause(e, T0 + 10_000);
    expect(snapshot(e, T0 + 50_000).planElapsedMs).toBe(10_000);
    expect(snapshot(e, T0 + 50_000).paused).toBe(true);
    e = resume(e, T0 + 50_000);
    expect(snapshot(e, T0 + 55_000).planElapsedMs).toBe(15_000);
    expect(summarize(e, T0 + 55_000).activeSec).toBe(15);
  });

  it('skips to the next segment without counting skipped time as ridden', () => {
    let e = createEngine(segs, T0);
    e = skip(e, T0 + 20_000); // skip remaining 40 s of "a"
    const s = snapshot(e, T0 + 20_000);
    expect(s.index).toBe(1);
    expect(s.segRemainingMs).toBe(30_000);
    const sum = summarize(e, T0 + 50_000); // rode 20 s of a + 30 s of b
    expect(sum.activeSec).toBe(50);
    expect(sum.standingSec).toBe(30);
    expect(sum.segmentsDone).toBe(2);
    // weighted resistance: (2*20 + 8*30) / 50 = 5.6
    expect(sum.avgResistance).toBe(5.6);
    // weighted rpm midpoint: (85*20 + 105*30)/50 = 97
    expect(sum.avgRpm).toBe(97);
  });

  it('skipping the last segment finishes the ride', () => {
    let e = createEngine(segs, T0);
    e = skip(e, T0 + 10_000);
    e = skip(e, T0 + 10_000);
    e = skip(e, T0 + 10_000);
    expect(snapshot(e, T0 + 10_000).finished).toBe(true);
    const sum = summarize(e, T0 + 10_000);
    expect(sum.completed).toBe(true);
    expect(sum.activeSec).toBe(10);
  });

  it('summarizes a full ride', () => {
    const e = createEngine(segs, T0);
    const sum = summarize(e, T0 + 999_999);
    expect(sum).toMatchObject({ activeSec: 180, plannedSec: 180, segmentsDone: 3, segmentsTotal: 3, standingSec: 30, completed: true });
  });
});

describe('cues', () => {
  const run = (from: number, to: number, step = 250, opts?: CueOptions) => {
    const e = createEngine(segs, T0);
    let t = newCueTracker();
    const out: { at: number; cue: Cue }[] = [];
    for (let ms = from; ms <= to; ms += step) {
      const r = nextCues(t, snapshot(e, T0 + ms), opts);
      t = r.tracker;
      r.cues.forEach((cue) => out.push({ at: ms, cue }));
    }
    return out;
  };

  it('starts, announces, counts down and changes', () => {
    const cues = run(0, 61_000);
    const types = cues.map((c) => c.cue.type);
    expect(types[0]).toBe('start');
    expect(types).toContain('announce');
    expect(cues.filter((c) => c.cue.type === 'count').map((c) => (c.cue as any).n)).toEqual([3, 2, 1]);
    const change = cues.find((c) => c.cue.type === 'change')!;
    expect(change.at).toBe(60_000);
    // announce happens 10 s before the change
    expect(cues.find((c) => c.cue.type === 'announce')!.at).toBe(50_000);
  });

  it('finishes once', () => {
    const cues = run(0, 200_000, 1000);
    expect(cues.filter((c) => c.cue.type === 'finish')).toHaveLength(1);
    expect(cues.filter((c) => c.cue.type === 'change')).toHaveLength(2);
  });

  it('honours the announce lead, capped at half the segment', () => {
    const at = (lead: number) => run(0, 61_000, 250, { announceLead: lead, countdown: true }).find((c) => c.cue.type === 'announce')!.at;
    expect(at(5)).toBe(55_000);
    expect(at(15)).toBe(45_000);
    // segment a is 60 s: a 45 s lead is capped at 30 s
    expect(at(45)).toBe(30_000);
  });

  it('can turn the 3-2-1 countdown off', () => {
    const cues = run(0, 61_000, 250, { announceLead: 10, countdown: false });
    expect(cues.some((c) => c.cue.type === 'count')).toBe(false);
    expect(cues.some((c) => c.cue.type === 'change')).toBe(true);
  });

  it('trackerAt resumes mid-ride without replaying start or past announcements', () => {
    const e = createEngine(segs, T0);
    const t = trackerAt(snapshot(e, T0 + 55_000));
    const r = nextCues(t, snapshot(e, T0 + 55_250));
    expect(r.cues).toEqual([]);
    const later = nextCues(r.tracker, snapshot(e, T0 + 57_000));
    expect(later.cues.map((c) => c.type)).toEqual(['count']);
  });

  it('opens the change window in the last 5 s before a change, not while paused or on the last segment', () => {
    const e = createEngine(segs, T0);
    expect(isChangeWindow(snapshot(e, T0 + 54_000))).toBe(false);
    expect(isChangeWindow(snapshot(e, T0 + 55_500))).toBe(true);
    expect(isChangeWindow(snapshot(e, T0 + 59_900))).toBe(true);
    expect(isChangeWindow(snapshot(e, T0 + 60_100))).toBe(false);
    expect(isChangeWindow(snapshot(pause(e, T0 + 57_000), T0 + 58_000))).toBe(false);
    // Last segment: there is nothing to change to.
    expect(isChangeWindow(snapshot(e, T0 + 177_000))).toBe(false);
  });
});
