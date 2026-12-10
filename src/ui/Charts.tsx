import { useEffect, useState } from 'react';
import Animated, { cancelAnimation, Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import { View, useWindowDimensions } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import type { Segment } from '../lib/types';
import { Tap } from './Pressable';
import { Text } from './Text';
import { space, useTheme } from './theme';

/** Circular progress (iOS activity-ring style, single ring). */
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * Circular progress. With `runMs`, the ring glides from `progress` to full over that many ms on
 * the UI thread, so it moves smoothly instead of stepping with each JS tick. It re-syncs only when
 * `syncKey` changes (new segment, pause/resume, skip).
 */
export function ProgressRing({
  size,
  stroke,
  progress,
  color,
  track,
  runMs,
  syncKey,
}: {
  size: number;
  stroke: number;
  progress: number;
  color?: string;
  track?: string;
  runMs?: number;
  syncKey?: string;
}) {
  const { c } = useTheme();
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const clamped = Math.min(1, Math.max(0, progress));
  const p = useSharedValue(clamped);
  const animated = runMs !== undefined;

  useEffect(() => {
    cancelAnimation(p);
    p.value = clamped;
    if (animated && runMs > 0 && clamped < 1) p.value = withTiming(1, { duration: runMs, easing: Easing.linear });
    // Re-sync only on syncKey; following every tick would restart the animation and cause jitter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animated ? syncKey : clamped]);

  useEffect(() => () => cancelAnimation(p), [p]);

  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: circ * (1 - p.value) }));

  return (
    <Svg width={size} height={size}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={track ?? c.fill} strokeWidth={stroke} fill="none" />
      <AnimatedCircle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke={color ?? c.accent}
        strokeWidth={stroke}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={`${circ} ${circ}`}
        animatedProps={animatedProps}
        rotation={-90}
        originX={size / 2}
        originY={size / 2}
      />
    </Svg>
  );
}

/**
 * Elevation-profile style preview of a plan: width ∝ duration, height ∝ resistance.
 * Standing segments are full accent, seated ones softer. Optional progress dims the past.
 */
/**
 * Segment bars sized by duration, heights by resistance. With `progress` (0..1) it becomes a ride
 * map: done bars are solid, the active one fills up to a playhead, upcoming bars are dimmed.
 */
export function IntensityStrip({ segments, height = 36, width, progress, activeIndex }: { segments: Segment[]; height?: number; width: number; progress?: number; activeIndex?: number }) {
  const { c } = useTheme();
  const total = segments.reduce((a, s) => a + s.seconds, 0) || 1;
  const gap = segments.length > 40 ? 0.5 : 1.5;
  const live = progress != null;
  const head = live ? Math.min(width, Math.max(0, progress * width)) : 0;
  const top = live ? 6 : 0; // room for the playhead dot
  // Left edge of each bar = sum of the previous segments' widths.
  const starts = segments.map((_, i) => (segments.slice(0, i).reduce((a, s) => a + s.seconds, 0) / total) * width);
  return (
    <Svg width={width} height={height + top}>
      {segments.map((s, i) => {
        const x = starts[i];
        const w = Math.max(1, (s.seconds / total) * width - gap);
        const h = Math.max(3, (s.resistance / 10) * height);
        const rx = Math.min(2.5, w / 2);
        const y = top + height - h;
        if (!live) {
          const isActive = activeIndex === i;
          return <Rect key={s.id + i} x={x} y={y} width={w} height={h} rx={rx} fill={c.accent} opacity={isActive ? 1 : s.position === 'standing' ? 0.9 : 0.5} />;
        }
        const filled = Math.min(w, Math.max(0, head - x));
        const dim = s.position === 'standing' ? 0.4 : 0.25;
        return (
          <G key={s.id + i}>
            {filled < w ? <Rect x={x} y={y} width={w} height={h} rx={rx} fill={c.accent} opacity={activeIndex === i ? dim + 0.15 : dim} /> : null}
            {filled > 0 ? <Rect x={x} y={y} width={filled} height={h} rx={Math.min(rx, filled / 2)} fill={c.accent} /> : null}
          </G>
        );
      })}
      {live ? (
        <G>
          <Rect x={Math.min(width - 2, Math.max(0, head - 1))} y={top - 2} width={2} height={height + 2} rx={1} fill={c.text} />
          <Circle cx={Math.min(width - 4, Math.max(4, head))} cy={4} r={4} fill={c.text} />
        </G>
      ) : null}
    </Svg>
  );
}

/** Vertical bars with rounded caps; tap a bar to see its value. */
export function BarChart({ data, height = 140, format = (v: number) => String(v), labelEvery = 1 }: { data: { label: string; value: number; tick?: string }[]; height?: number; format?: (v: number) => string; labelEvery?: number }) {
  const { c } = useTheme();
  const { width: screenW } = useWindowDimensions();
  const width = screenW - space(16);
  const [selected, setSelected] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const slot = width / data.length;
  const barW = Math.min(18, slot * 0.55);
  const sel = selected ?? data.length - 1;
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space(2), marginBottom: space(3) }}>
        <Text variant="title" tabular>
          {format(data[sel]?.value ?? 0)}
        </Text>
        <Text variant="footnote" color="secondary">
          {data[sel]?.label}
        </Text>
      </View>
      <View style={{ height, flexDirection: 'row', alignItems: 'flex-end' }}>
        {data.map((d, i) => {
          const h = d.value > 0 ? Math.max(4, (d.value / max) * height) : 3;
          return (
            <Tap key={i} haptic="select" onPress={() => setSelected(i)} style={{ width: slot, height, justifyContent: 'flex-end', alignItems: 'center' }}>
              <View style={{ width: barW, height: h, borderRadius: barW / 2, backgroundColor: d.value > 0 ? c.accent : c.fill, opacity: i === sel ? 1 : 0.55 }} />
            </Tap>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', marginTop: space(2) }}>
        {data.map((d, i) =>
          i % labelEvery === 0 ? (
            <View key={i} style={{ width: slot * Math.min(labelEvery, data.length - i) }}>
              <Text variant="caption" color="tertiary" numberOfLines={1} style={{ width: slot * labelEvery }}>
                {d.tick ?? d.label}
              </Text>
            </View>
          ) : null,
        )}
      </View>
    </View>
  );
}

/** Horizontal bars for category breakdowns. */
export function HBarChart({ data, format }: { data: { label: string; value: number; sub?: string }[]; format: (v: number) => string }) {
  const { c } = useTheme();
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <View style={{ gap: space(3) }}>
      {data.map((d) => (
        <View key={d.label}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: space(1.5) }}>
            <Text variant="subhead">{d.label}</Text>
            <Text variant="subhead" color="secondary" tabular>
              {format(d.value)}
              {d.sub ? ` · ${d.sub}` : ''}
            </Text>
          </View>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: c.fill }}>
            <View style={{ width: `${(d.value / max) * 100}%`, height: 8, borderRadius: 4, backgroundColor: c.accent }} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** GitHub-style activity grid: columns are weeks (Mon→Sun top to bottom). */
/** Calendar heat map: one column per week (Mon–Sun), days after today drawn faint. */
export function ActivityGrid({ days }: { days: { start: number; minutes: number }[] }) {
  const { c } = useTheme();
  const { width: screenW } = useWindowDimensions();
  if (days.length === 0) return null;
  const firstDow = (new Date(days[0].start).getDay() + 6) % 7;
  const cells: ({ minutes: number } | null)[] = [...Array(firstDow).fill(null), ...days];
  const cols = Math.ceil(cells.length / 7);
  const gap = 5;
  const labelW = 14;
  const size = Math.min(26, (screenW - space(16) - labelW - gap * cols) / cols);
  const max = Math.max(30, ...days.map((d) => d.minutes));
  const letters = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  return (
    <View style={{ flexDirection: 'row', gap }}>
      <View style={{ gap, width: labelW }}>
        {letters.map((l, i) => (
          <View key={i} style={{ height: size, justifyContent: 'center' }}>
            <Text variant="caption" color="tertiary" style={{ fontSize: 10, lineHeight: 12 }}>
              {i % 2 === 0 ? l : ''}
            </Text>
          </View>
        ))}
      </View>
      {Array.from({ length: cols }).map((_, col) => (
        <View key={col} style={{ gap }}>
          {Array.from({ length: 7 }).map((__, row) => {
            const cell = cells[col * 7 + row];
            // null = before the range, undefined = after today
            const ridden = cell != null && cell.minutes > 0;
            const op = cell === null ? 0 : cell === undefined ? 0.35 : ridden ? 0.3 + 0.7 * Math.min(1, cell.minutes / max) : 1;
            return <View key={row} style={{ width: size, height: size, borderRadius: size / 3.5, backgroundColor: ridden ? c.accent : c.fill, opacity: op }} />;
          })}
        </View>
      ))}
    </View>
  );
}

export function Sparkline({ values, height = 60, min = 0, max = 10 }: { values: number[]; height?: number; min?: number; max?: number }) {
  const { c } = useTheme();
  const { width: screenW } = useWindowDimensions();
  const width = screenW - space(16);
  if (values.length < 2) {
    return (
      <Text variant="footnote" color="secondary">
        Ride a couple more times to see your trend.
      </Text>
    );
  }
  const pts = values.map((v, i) => [(i / (values.length - 1)) * (width - 8) + 4, height - 4 - ((v - min) / (max - min)) * (height - 8)]);
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${d} L${pts[pts.length - 1][0]},${height} L${pts[0][0]},${height} Z`;
  const [lx, ly] = pts[pts.length - 1];
  return (
    <Svg width={width} height={height}>
      <Path d={area} fill={c.accent} opacity={0.12} />
      <Path d={d} stroke={c.accent} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      <Circle cx={lx} cy={ly} r={4} fill={c.accent} />
    </Svg>
  );
}
