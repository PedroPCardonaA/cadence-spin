import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Line } from 'react-native-svg';
import { ProgressRing } from './Charts';
import { useTheme } from './theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedLine = Animated.createAnimatedComponent(Line);

/** Degrees between the trailing dots of the pedal marker's tail. */
const TAIL_STEP = 11;
const TAIL = [1, 2, 3];

/** One dot on the cadence track, `lag` degrees behind the pedal at `phase` degrees. */
function TrackDot({ angle, phase, lag, cx, cy, r, size, color, opacity }: { angle: SharedValue<number>; phase: number; lag: number; cx: number; cy: number; r: number; size: number; color: string; opacity: number }) {
  const props = useAnimatedProps(() => {
    const a = ((angle.value + phase - lag - 90) * Math.PI) / 180;
    return { cx: cx + r * Math.cos(a), cy: cy + r * Math.sin(a) };
  });
  return <AnimatedCircle animatedProps={props} r={size} fill={color} opacity={opacity} />;
}

/** A pedal: a solid dot with a short fading tail behind it. */
function Pedal({ angle, phase, cx, cy, r, dot, color }: { angle: SharedValue<number>; phase: number; cx: number; cy: number; r: number; dot: number; color: string }) {
  return (
    <>
      {TAIL.map((o) => (
        <TrackDot key={o} angle={angle} phase={phase} lag={o * TAIL_STEP} cx={cx} cy={cy} r={r} size={dot * (1 - o * 0.2)} color={color} opacity={0.5 - o * 0.13} />
      ))}
      <TrackDot angle={angle} phase={phase} lag={0} cx={cx} cy={cy} r={r} size={dot} color={color} opacity={1} />
    </>
  );
}

/**
 * The ride timer ring: segment progress on the inner ring and, on the outer track, two pedals
 * half a turn apart that lap once per revolution at the target cadence, so the rider can match
 * the tempo. They run on the UI thread and keep their phase when the cadence changes.
 */
export function CadenceRing({
  size,
  stroke,
  progress,
  runMs,
  syncKey,
  rpm,
  running,
  alert = false,
  alertColor,
  children,
}: {
  size: number;
  stroke: number;
  progress: number;
  runMs: number;
  syncKey: string;
  /** Target cadence (revolutions per minute) the marker laps at. */
  rpm: number;
  /** Whether the marker moves (false while paused). */
  running: boolean;
  /** Pulses the progress ring (the last seconds before a change). */
  alert?: boolean;
  alertColor?: string;
  children?: ReactNode;
}) {
  const { c } = useTheme();
  const dot = Math.max(3.5, stroke * 0.55);
  const trackR = size / 2 - dot - 1;
  const inner = size - 4 * dot - Math.max(6, stroke);
  const mid = size / 2;

  // Pedals: angle advanced by frame time × cadence, so changing rpm never makes them jump.
  const angle = useSharedValue(0);
  const rate = useSharedValue(rpm);
  useEffect(() => {
    rate.value = rpm;
  }, [rpm, rate]);
  const frame = useFrameCallback((f) => {
    const dt = f.timeSincePreviousFrame ?? 0;
    // Clamp long gaps (e.g. the app returning from the background) so the dot doesn't spin wildly.
    angle.value = (angle.value + (Math.min(dt, 100) / 1000) * (rate.value / 60) * 360) % 360;
  }, false);
  useEffect(() => {
    frame.setActive(running);
  }, [running, frame]);

  // The 12 o'clock tick lights up as either pedal passes it: two beats per revolution.
  const tickProps = useAnimatedProps(() => {
    const half = angle.value % 180;
    const fromTop = Math.min(half, 180 - half);
    return { opacity: 0.3 + 0.7 * Math.max(0, 1 - fromTop / 35) };
  });

  // Change alert: the progress ring pulses.
  const pulse = useSharedValue(0);
  useEffect(() => {
    cancelAnimation(pulse);
    if (alert) pulse.value = withRepeat(withTiming(1, { duration: 450, easing: Easing.inOut(Easing.quad) }), -1, true);
    else pulse.value = withTiming(0, { duration: 150 });
  }, [alert, pulse]);
  useEffect(() => () => cancelAnimation(pulse), [pulse]);
  const pulseStyle = useAnimatedStyle(() => ({ opacity: 1 - 0.45 * pulse.value, transform: [{ scale: 1 + 0.025 * pulse.value }] }));

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={pulseStyle}>
        <ProgressRing size={inner} stroke={stroke} progress={progress} runMs={runMs} syncKey={syncKey} color={alert ? (alertColor ?? c.warn) : undefined} />
      </Animated.View>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={mid} cy={mid} r={trackR} stroke={c.fill} strokeWidth={Math.max(1.5, dot * 0.45)} fill="none" />
        <AnimatedLine animatedProps={tickProps} x1={mid} y1={mid - trackR - dot} x2={mid} y2={mid - trackR + dot} stroke={c.accent} strokeWidth={Math.max(2, dot * 0.55)} strokeLinecap="round" />
        <Pedal angle={angle} phase={0} cx={mid} cy={mid} r={trackR} dot={dot} color={c.text} />
        <Pedal angle={angle} phase={180} cx={mid} cy={mid} r={trackR} dot={dot} color={c.accent} />
      </Svg>
      <View style={{ position: 'absolute', alignItems: 'center', justifyContent: 'center', width: inner - stroke * 2, height: inner - stroke * 2 }}>{children}</View>
    </View>
  );
}
