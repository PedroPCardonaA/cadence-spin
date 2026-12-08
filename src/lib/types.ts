export type Position = 'seated' | 'standing';
export type SegmentRole = 'warmup' | 'main' | 'cooldown';

export type Segment = {
  id: string;
  name: string;
  /** Duration in seconds (multiples of 15 for presets/editor). */
  seconds: number;
  /** Target cadence range in RPM. */
  rpm: [number, number];
  /** Resistance / intensity, 1–10. */
  resistance: number;
  position: Position;
  /** Warm-up and cool-down stay (mostly) fixed when scaling; main segments repeat and stretch. */
  role: SegmentRole;
};

export type Plan = {
  id: string;
  name: string;
  description: string;
  segments: Segment[];
  isPreset: boolean;
};

export type CueMode = 'voice' | 'quiet';

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
