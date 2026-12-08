import { randomSegments } from '../lib/random';
import { STEP, totalSeconds } from '../lib/scale';

const HARD = ['Standing climb', 'Sprint', 'Power'];

describe('randomSegments', () => {
  const seeds = Array.from({ length: 200 }, (_, i) => i * 7919 + 1);

  it('fills the chosen length exactly, in 15 s steps', () => {
    for (const minutes of [10, 20, 30, 45, 60, 90]) {
      for (const seed of seeds) {
        const segs = randomSegments(seed, minutes);
        expect(totalSeconds(segs)).toBe(minutes * 60);
        expect(segs.every((s) => s.seconds > 0 && s.seconds % STEP === 0)).toBe(true);
      }
    }
  });

  it('starts with a warm-up and ends with a cool-down', () => {
    const segs = randomSegments(42, 30);
    expect(segs[0].role).toBe('warmup');
    expect(segs[segs.length - 1].role).toBe('cooldown');
    expect(segs.slice(1, -1).every((s) => s.role === 'main')).toBe(true);
  });

  it('never repeats an effort back to back and recovers after hard efforts', () => {
    for (const seed of seeds) {
      const main = randomSegments(seed, 45).slice(1, -1);
      for (let i = 1; i < main.length; i++) expect(main[i].name).not.toBe(main[i - 1].name);
      main.forEach((s, i) => {
        if (HARD.includes(s.name) && i < main.length - 1) expect(main[i + 1].name).toBe('Recover');
      });
    }
  });

  it('is deterministic per seed and varies between seeds', () => {
    expect(randomSegments(7, 30)).toEqual(randomSegments(7, 30));
    const names = new Set(seeds.slice(0, 20).map((s) => randomSegments(s, 30).map((x) => x.name).join()));
    expect(names.size).toBeGreaterThan(15);
  });

  it('has unique segment ids', () => {
    const segs = randomSegments(3, 60);
    expect(new Set(segs.map((s) => s.id)).size).toBe(segs.length);
  });
});
