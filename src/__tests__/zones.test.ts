import { hrZone, planEffort } from '../lib/zones';

describe('hrZone', () => {
  it('maps resistance to zones, two steps per zone', () => {
    expect(hrZone({ resistance: 1, rpm: [80, 90] }).zone).toBe(1);
    expect(hrZone({ resistance: 2, rpm: [80, 90] }).zone).toBe(1);
    expect(hrZone({ resistance: 3, rpm: [80, 90] }).zone).toBe(2);
    expect(hrZone({ resistance: 5, rpm: [85, 95] }).zone).toBe(3);
    expect(hrZone({ resistance: 8, rpm: [60, 70] }).zone).toBe(4);
    expect(hrZone({ resistance: 10, rpm: [60, 70] }).zone).toBe(5);
  });

  it('bumps sprints up a zone and clamps at 5', () => {
    expect(hrZone({ resistance: 6, rpm: [105, 120] }).zone).toBe(4);
    expect(hrZone({ resistance: 10, rpm: [110, 120] }).zone).toBe(5);
  });

  it('returns the % of max HR band', () => {
    expect(hrZone({ resistance: 5, rpm: [85, 95] }).pct).toEqual([70, 80]);
    expect(hrZone({ resistance: 1, rpm: [70, 80] }).pct).toEqual([50, 60]);
  });
});

describe('planEffort', () => {
  const seg = (resistance: number, role: 'warmup' | 'main' | 'cooldown' = 'main') => ({ resistance, role });

  it('rates by the hardest main block', () => {
    expect(planEffort([seg(3, 'warmup'), seg(5), seg(2, 'cooldown')])).toBe('Easy');
    expect(planEffort([seg(3, 'warmup'), seg(5), seg(7)])).toBe('Moderate');
    expect(planEffort([seg(4), seg(8), seg(3)])).toBe('Hard');
  });

  it('ignores warm-up and cool-down unless that is all there is', () => {
    expect(planEffort([seg(9, 'warmup'), seg(4)])).toBe('Easy');
    expect(planEffort([seg(6, 'warmup')])).toBe('Moderate');
  });
});
