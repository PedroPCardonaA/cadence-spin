import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, View, type ScrollViewProps, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from './Icon';
import { Tap } from './Pressable';
import { Text } from './Text';
import { radius, space, useTheme } from './theme';

export function Screen({ children, scroll = true, ...rest }: { children: ReactNode; scroll?: boolean } & ScrollViewProps) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  if (!scroll) {
    return <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>{children}</View>;
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        {...rest}
        style={{ flex: 1 }}
        contentContainerStyle={[{ paddingTop: insets.top + space(2), paddingBottom: insets.bottom + space(28), paddingHorizontal: space(4) }, rest.contentContainerStyle]}
      >
        {children}
      </ScrollView>
      {/* Keeps scrolled content from running under the status bar. */}
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: c.bg }} />
    </View>
  );
}

/** iOS-style large title header, with optional back button and right accessory. */
export function LargeHeader({ title, subtitle, back, right }: { title: string; subtitle?: string; back?: boolean | string; right?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ marginBottom: space(5) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 36 }}>
        {back ? (
          <Tap onPress={() => router.back()} style={{ flexDirection: 'row', alignItems: 'center', marginLeft: -space(2), padding: space(1) }} hitSlop={8}>
            <Icon name="back" size={24} color={c.accent} />
            <Text color="accent">{typeof back === 'string' ? back : 'Back'}</Text>
          </Tap>
        ) : (
          <View />
        )}
        {right}
      </View>
      <Text variant="largeTitle">{title}</Text>
      {subtitle ? (
        <Text variant="subhead" color="secondary" style={{ marginTop: space(1) }}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

export function Card({ children, style, padded = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  const { c } = useTheme();
  return <View style={[{ backgroundColor: c.card, borderRadius: radius.card, padding: padded ? space(4) : 0, overflow: 'hidden' }, style]}>{children}</View>;
}

export function SectionTitle({ children, right }: { children: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: space(6), marginBottom: space(2), paddingHorizontal: space(1) }}>
      <Text variant="footnote" color="secondary" style={{ textTransform: 'uppercase', letterSpacing: 0.4 }}>
        {children}
      </Text>
      {right}
    </View>
  );
}

/** Row inside a grouped Card, with hairline separator. */
export function Row({
  title,
  subtitle,
  value,
  left,
  onPress,
  onLongPress,
  last,
  chevron = !!onPress,
}: {
  title: string;
  subtitle?: string;
  value?: string;
  left?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  last?: boolean;
  chevron?: boolean;
}) {
  const { c } = useTheme();
  const content = (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: space(4) }}>
      {left ? <View style={{ marginRight: space(3) }}>{left}</View> : null}
      <View
        style={{
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          paddingVertical: space(3),
          paddingRight: space(4),
          borderBottomWidth: last ? 0 : 0.5,
          borderBottomColor: c.separator,
          minHeight: 52,
        }}
      >
        <View style={{ flex: 1 }}>
          <Text>{title}</Text>
          {subtitle ? (
            <Text variant="footnote" color="secondary">
              {subtitle}
            </Text>
          ) : null}
        </View>
        {value ? (
          <Text color="secondary" tabular>
            {value}
          </Text>
        ) : null}
        {chevron ? <Icon name="chevron" size={18} color={c.tertiary} /> : null}
      </View>
    </View>
  );
  if (!onPress && !onLongPress) return content;
  return (
    <Tap onPress={onPress} onLongPress={onLongPress} haptic={onPress ? 'select' : false}>
      {content}
    </Tap>
  );
}

export function Button({
  title,
  onPress,
  kind = 'primary',
  icon,
  style,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'plain' | 'danger';
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const bg = kind === 'primary' ? c.accent : kind === 'secondary' ? c.fill : 'transparent';
  const fg = kind === 'primary' ? 'onAccent' : kind === 'danger' ? 'danger' : 'accent';
  return (
    <Tap
      onPress={onPress}
      haptic="medium"
      style={[
        { backgroundColor: bg, borderRadius: 14, height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space(2), paddingHorizontal: space(5) },
        style,
      ]}
    >
      {icon}
      <Text variant="headline" color={fg}>
        {title}
      </Text>
    </Tap>
  );
}

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  format = String,
}: {
  options: T[];
  value: T;
  onChange: (v: T) => void;
  format?: (v: T) => string;
}) {
  const { c, isDark } = useTheme();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: c.fill, borderRadius: 9, padding: 2 }}>
      {options.map((o) => {
        const selected = o === value;
        return (
          <Tap
            key={String(o)}
            haptic="select"
            onPress={() => onChange(o)}
            style={{
              flex: 1,
              paddingVertical: 7,
              borderRadius: 7,
              alignItems: 'center',
              backgroundColor: selected ? (isDark ? '#636366' : '#FFFFFF') : 'transparent',
              elevation: selected ? 1 : 0,
            }}
          >
            <Text variant="subhead" weight={selected ? 'semibold' : 'medium'}>
              {format(o)}
            </Text>
          </Tap>
        );
      })}
    </View>
  );
}

export function Stepper({
  label,
  value,
  onChange,
  step = 1,
  min = 0,
  max = 999,
  format = String,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  format?: (v: number) => string;
}) {
  const { c } = useTheme();
  const btn = (icon: 'minus' | 'plus', delta: number, disabled: boolean) => (
    <Tap
      haptic="select"
      disabled={disabled}
      onPress={() => onChange(Math.min(max, Math.max(min, value + delta)))}
      style={{ width: 40, height: 32, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.3 : 1 }}
    >
      <Icon name={icon} size={18} />
    </Tap>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: space(2) }}>
      <Text color="secondary">{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
        <Text tabular weight="medium" style={{ minWidth: 64, textAlign: 'right' }}>
          {format(value)}
        </Text>
        <View style={{ flexDirection: 'row', backgroundColor: c.fill, borderRadius: 8 }}>
          {btn('minus', -step, value <= min)}
          <View style={{ width: 0.5, backgroundColor: c.separator, marginVertical: 6 }} />
          {btn('plus', step, value >= max)}
        </View>
      </View>
    </View>
  );
}

export function MetricPill({ label, value }: { label: string; value: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.fill, borderRadius: 12, paddingVertical: space(2.5), paddingHorizontal: space(3), alignItems: 'center', justifyContent: 'center' }}>
      <Text variant="title2" tabular>
        {value}
      </Text>
      <Text variant="caption" color="secondary" style={{ marginTop: 2 }}>
        {label}
      </Text>
    </View>
  );
}
