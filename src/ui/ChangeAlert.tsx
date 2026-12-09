import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import type { Segment } from '../lib/types';
import { Icon } from './Icon';
import { RiderFigure } from './RiderFigure';
import { Text } from './Text';
import { fonts, space, useTheme } from './theme';

const LEVELS = 10;

/**
 * Bar `level` (1-based) of the gauge. Bars in the changing range light up one by one (going up)
 * or switch off from the top (going down) as `t` runs 0→1, on a loop.
 */
function GaugeBar({ level, from, to, t, w, h, gap, color, base, track }: { level: number; from: number; to: number; t: SharedValue<number>; w: number; h: number; gap: number; color: string; base: string; track: string }) {
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  const changing = level > lo && level <= hi;
  const steps = hi - lo;
  const style = useAnimatedStyle(() => {
    if (!changing) return { opacity: 1 };
    const k = level - lo; // 1..steps from the bottom of the range
    const threshold = to > from ? k / (steps + 1) : (steps - k + 1) / (steps + 1);
    const lit = to > from ? t.value >= threshold : t.value < threshold;
    return { opacity: lit ? 1 : 0.18 };
  });
  const bg = changing ? color : level <= lo ? base : track;
  return <Animated.View style={[{ width: w, height: h * (0.3 + (0.7 * level) / LEVELS), marginLeft: level > 1 ? gap : 0, borderRadius: w / 2, backgroundColor: bg }, style]} />;
}

function ResistanceGauge({ from, to, height, color }: { from: number; to: number; height: number; color: string }) {
  const { c } = useTheme();
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = 0;
    t.value = withRepeat(withTiming(1, { duration: 1100, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(t);
  }, [from, to, t]);
  const w = Math.max(3, height / 7);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', height }}>
      {Array.from({ length: LEVELS }, (_, i) => (
        <GaugeBar key={i} level={i + 1} from={from} to={to} t={t} w={w} h={height} gap={w * 0.45} color={color} base={c.secondary} track={c.fill} />
      ))}
    </View>
  );
}

const rpmText = (s: Segment) => `${s.rpm[0]}–${s.rpm[1]}`;

/**
 * Shown in the last seconds before a segment change: a countdown and what changes, led by the
 * resistance (animated gauge), then position (rider figures) or, failing both, cadence.
 * `unit` scales everything (1 = full screen; PiP passes a smaller value).
 */
export function ChangeAlert({ current, next, remainingMs, compact = false, unit = 1 }: { current: Segment; next: Segment; remainingMs: number; compact?: boolean; unit?: number }) {
  const { c } = useTheme();
  const n = Math.max(1, Math.ceil(remainingMs / 1000));
  const dRes = next.resistance - current.resistance;
  const posChange = next.position !== current.position;
  const color = dRes > 0 ? c.warn : dRes < 0 ? c.ease : c.accent;
  const soft = dRes > 0 ? c.warnSoft : dRes < 0 ? c.easeSoft : c.accentSoft;
  const label = dRes > 0 ? 'Add resistance' : dRes < 0 ? 'Ease off' : posChange ? (next.position === 'standing' ? 'Stand up' : 'Sit down') : 'Change cadence';

  const digit = (
    <Text tabular style={{ fontFamily: fonts.light, fontSize: 52 * unit, lineHeight: 58 * unit, color, minWidth: 34 * unit, textAlign: 'center' }}>
      {n}
    </Text>
  );

  const change =
    dRes !== 0 ? (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(1) * unit }}>
        <Text tabular weight="semibold" style={{ fontSize: 22 * unit, lineHeight: 28 * unit, color: c.secondary }}>
          R{current.resistance}
        </Text>
        <Icon name={dRes > 0 ? 'up' : 'down'} size={20 * unit} color={color} />
        <Text tabular weight="bold" style={{ fontSize: 26 * unit, lineHeight: 32 * unit, color }}>
          R{next.resistance}
        </Text>
      </View>
    ) : posChange ? null : (
      <Text tabular weight="semibold" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 18 * unit, lineHeight: 24 * unit }}>
        {rpmText(current)} → {rpmText(next)} rpm
      </Text>
    );

  const figures = posChange ? (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(1) * unit }}>
      <RiderFigure position={current.position} size={(dRes !== 0 ? 26 : 40) * unit} color={c.secondary} bikeColor={c.tertiary} />
      <Icon name="chevron" size={16 * unit} color={color} />
      <RiderFigure position={next.position} size={(dRes !== 0 ? 26 : 40) * unit} color={color} />
    </View>
  ) : null;

  if (compact) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', gap: 2 * unit }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) * unit }}>
          {digit}
          {dRes !== 0 ? <ResistanceGauge from={current.resistance} to={next.resistance} height={30 * unit} color={color} /> : null}
        </View>
        {change}
        {figures}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: soft, borderRadius: 16, paddingHorizontal: space(4), gap: space(4) }}>
      {digit}
      <View style={{ flex: 1, gap: space(1) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space(2) }}>
          {change ?? figures}
          {dRes !== 0 ? <ResistanceGauge from={current.resistance} to={next.resistance} height={34} color={color} /> : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text variant="footnote" weight="semibold" style={{ color }}>
            {label}
          </Text>
          {dRes !== 0 ? figures : null}
        </View>
      </View>
    </View>
  );
}
