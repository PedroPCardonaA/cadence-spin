import type { Plan, Position, Segment, SegmentRole } from '../lib/types';

const s = (
  id: string,
  name: string,
  seconds: number,
  rpm: [number, number],
  resistance: number,
  position: Position = 'seated',
  role: SegmentRole = 'main',
): Segment => ({ id, name, seconds, rpm, resistance, position, role });

const warmup = (sec = 300) => s('wu', 'Warm-up', sec, [80, 90], 3, 'seated', 'warmup');
const cooldown = (sec = 240) => s('cd', 'Cool-down', sec, [70, 80], 2, 'seated', 'cooldown');

export const PRESETS: Plan[] = [
  {
    id: 'preset-endurance',
    name: 'Endurance',
    description: 'Steady aerobic work with short tempo and climb blocks.',
    isPreset: true,
    segments: [
      warmup(),
      s('e1', 'Steady', 360, [85, 95], 5),
      s('e2', 'Tempo', 180, [90, 100], 6),
      s('e3', 'Climb', 120, [65, 75], 7, 'standing'),
      cooldown(),
    ],
  },
  {
    id: 'preset-hiit',
    name: 'HIIT',
    description: 'Short all-out sprints and power bursts with recoveries.',
    isPreset: true,
    segments: [
      warmup(),
      s('h1', 'Sprint', 30, [105, 120], 6),
      s('h2', 'Recover', 90, [80, 90], 3),
      s('h3', 'Power', 45, [70, 80], 8, 'standing'),
      s('h4', 'Recover', 75, [80, 90], 3),
      cooldown(),
    ],
  },
  {
    id: 'preset-hills',
    name: 'Hills',
    description: 'Rolling climbs, seated and out of the saddle.',
    isPreset: true,
    segments: [
      warmup(),
      s('k1', 'Flat road', 120, [85, 95], 4),
      s('k2', 'Seated climb', 120, [70, 80], 7),
      s('k3', 'Standing climb', 60, [60, 70], 8, 'standing'),
      s('k4', 'Descent', 60, [95, 105], 3),
      cooldown(),
    ],
  },
  {
    id: 'preset-pyramid',
    name: 'Pyramid',
    description: 'Build up the effort step by step, then come back down.',
    isPreset: true,
    segments: [
      warmup(),
      s('p1', 'Step 1', 60, [90, 100], 5),
      s('p2', 'Step 2', 120, [85, 95], 6),
      s('p3', 'Peak', 180, [75, 85], 8, 'standing'),
      s('p4', 'Step 2', 120, [85, 95], 6),
      s('p5', 'Step 1', 60, [90, 100], 5),
      s('p6', 'Recover', 120, [80, 90], 3),
      cooldown(),
    ],
  },
  {
    id: 'preset-steady',
    name: 'Steady Ride',
    description: 'One continuous effort at the same cadence and resistance. Find your rhythm and hold it.',
    isPreset: true,
    segments: [warmup(), s('st', 'Steady', 1200, [85, 95], 5), cooldown()],
  },
  {
    id: 'preset-recovery',
    name: 'Recovery Ride',
    description: 'Easy spinning to loosen the legs.',
    isPreset: true,
    segments: [
      warmup(180),
      s('r1', 'Easy spin', 480, [85, 95], 3),
      s('r2', 'Light tempo', 120, [90, 100], 4),
      cooldown(300),
    ],
  },
];

export const DURATION_OPTIONS = [20, 30, 45, 60];
