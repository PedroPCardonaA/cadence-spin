import { PRESETS } from '../data/presets';
import { formatClock, scalePlan, totalSeconds } from '../lib/scale';

describe('scalePlan', () => {
  for (const plan of PRESETS) {
    for (const minutes of [20, 30, 45, 60, 90]) {
      it(`${plan.name} scales to exactly ${minutes} min`, () => {
        const segs = scalePlan(plan, minutes);
        expect(totalSeconds(segs)).toBe(minutes * 60);
        for (const s of segs) {
          expect(s.seconds).toBeGreaterThanOrEqual(15);
          expect(s.seconds % 15).toBe(0);
        }
        // Warm-up first, cool-down last.
        expect(segs[0].role).toBe('warmup');
        expect(segs[segs.length - 1].role).toBe('cooldown');
        // ids are unique (repeated blocks get suffixed ids).
        expect(new Set(segs.map((s) => s.id)).size).toBe(segs.length);
      });
    }
  }

  it('repeats the main block for longer sessions', () => {
    const hiit = PRESETS.find((p) => p.id === 'preset-hiit')!;
    const short = scalePlan(hiit, 20).filter((s) => s.role === 'main').length;
    const long = scalePlan(hiit, 60).filter((s) => s.role === 'main').length;
    expect(long).toBeGreaterThan(short);
  });

  it('keeps warm-up within 35% for very short sessions', () => {
    const segs = scalePlan(PRESETS[0], 10);
    const fixed = totalSeconds(segs.filter((s) => s.role !== 'main'));
    expect(fixed).toBeLessThanOrEqual(10 * 60 * 0.35 + 15);
    expect(totalSeconds(segs)).toBe(600);
  });

  it('keeps a steady ride as one continuous main block at any length', () => {
    const steady = PRESETS.find((p) => p.id === 'preset-steady')!;
    for (const minutes of [20, 30, 45, 60, 90]) {
      const main = scalePlan(steady, minutes).filter((s) => s.role === 'main');
      expect(main).toHaveLength(1);
      expect(main[0].rpm).toEqual([85, 95]);
    }
  });

  it('handles a plan with only main segments', () => {
    const segs = scalePlan({ segments: [{ ...PRESETS[1].segments[1] }] }, 15);
    expect(totalSeconds(segs)).toBe(900);
  });
});

describe('formatClock', () => {
  it('formats', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(59.2)).toBe('1:00');
    expect(formatClock(125)).toBe('2:05');
    expect(formatClock(3725)).toBe('1:02:05');
  });
});
