import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import type { Position } from '../lib/types';
import { useTheme } from './theme';

type Pt = [number, number];

// Side view of a spin bike (facing right) in a 38×45 box: x 6..44, y -8..37.
const VIEW = { x: 6, y: -8, w: 38, h: 45 };
const CRANK: Pt = [22, 27];
const PEDAL: Pt = [CRANK[0] + 4 * Math.cos(Math.PI / 6), CRANK[1] + 4 * Math.sin(Math.PI / 6)];
const HANDS: Pt = [37, 8];
const THIGH = 11;
const SHIN = 12;

/** Knee from hip and foot: the two-circle intersection on the forward (right) side. */
function knee(hip: Pt, foot: Pt): Pt {
  const dx = foot[0] - hip[0];
  const dy = foot[1] - hip[1];
  const d = Math.min(THIGH + SHIN - 0.01, Math.hypot(dx, dy));
  const a = (THIGH * THIGH - SHIN * SHIN + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, THIGH * THIGH - a * a));
  const px = hip[0] + (a * dx) / d;
  const py = hip[1] + (a * dy) / d;
  const k1: Pt = [px - (h * dy) / d, py + (h * dx) / d];
  const k2: Pt = [px + (h * dy) / d, py - (h * dx) / d];
  return k1[0] > k2[0] ? k1 : k2;
}

const POSES: Record<Position, { hip: Pt; shoulder: Pt; head: Pt }> = {
  // Sitting on the saddle, back leaning forward.
  seated: { hip: [16, 14], shoulder: [26.5, 5.5], head: [29, 2.4] },
  // Out of the saddle, hips over the cranks.
  standing: { hip: [22, 7], shoulder: [30.5, -1.5], head: [32.6, -4.6] },
};

const pts = (...p: Pt[]) => p.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');

/** Rider on a spin bike, seated or standing. `size` is the height. */
export function RiderFigure({ position, size = 40, color, bikeColor }: { position: Position; size?: number; color?: string; bikeColor?: string }) {
  const { c } = useTheme();
  const rider = color ?? c.accent;
  const bike = bikeColor ?? c.secondary;
  const pose = POSES[position];
  const k = knee(pose.hip, PEDAL);
  const width = (size * VIEW.w) / VIEW.h;
  const body = { stroke: rider, strokeWidth: 2.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  const frame = { stroke: bike, strokeWidth: 1.8, strokeLinecap: 'round' as const };
  return (
    <Svg width={width} height={size} viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`}>
      {/* Bike */}
      <Line x1={9} y1={35} x2={42} y2={35} {...frame} strokeWidth={2.2} />
      <Line x1={14} y1={35} x2={19} y2={27} {...frame} />
      <Line x1={16} y1={16} x2={19} y2={27} {...frame} />
      <Line x1={12.5} y1={15.5} x2={19.5} y2={15.5} {...frame} strokeWidth={2.4} />
      <Line x1={19} y1={27} x2={36} y2={27} {...frame} />
      <Line x1={36} y1={27} x2={35} y2={8.5} {...frame} />
      <Line x1={33} y1={8} x2={38.5} y2={8} {...frame} strokeWidth={2.2} />
      <Line x1={38} y1={35} x2={36} y2={27} {...frame} />
      <Circle cx={36} cy={27} r={6} stroke={bike} strokeWidth={1.8} fill="none" />
      <Line x1={CRANK[0]} y1={CRANK[1]} x2={PEDAL[0]} y2={PEDAL[1]} {...frame} />
      {/* Rider */}
      <Polyline points={pts(HANDS, pose.shoulder, pose.hip, k, PEDAL)} {...body} />
      <Circle cx={pose.head[0]} cy={pose.head[1]} r={2.8} fill={rider} />
    </Svg>
  );
}
