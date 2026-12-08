import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Native from '../../modules/spin-pip';
import type { Snapshot } from '../lib/engine';
import { formatClock } from '../lib/scale';
import { useSession } from '../store/session';
import { useSettings } from '../store/settings';
import { IntensityStrip, ProgressRing } from '../ui/Charts';
import { Icon, type IconName } from '../ui/Icon';
import { Card, MetricPill } from '../ui/Layout';
import { Tap } from '../ui/Pressable';
import { Text } from '../ui/Text';
import { fonts, space, useTheme } from '../ui/theme';

const posLabel = (p: string) => (p === 'standing' ? 'Standing' : 'Seated');

/** Compact layout shown inside the floating Picture-in-Picture window. */
function PipView({ snap, planLength }: { snap: Snapshot; planLength: number }) {
  const { c } = useTheme();
  // Size text from the view's measured size: window dimensions can lag behind PiP resizes.
  const [box, setBox] = useState({ width: 0, height: 0 });
  const seg = snap.segment;
  const unit = Math.min(box.height / 7, box.width / 11);
  const timeSize = unit * 3;
  const small = Math.max(8, unit * 0.95);
  return (
    <View
      onLayout={(e) => setBox({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
      style={{ flex: 1, backgroundColor: c.bg, paddingHorizontal: unit * 0.6, paddingTop: unit * 0.5, paddingBottom: unit * 0.5, justifyContent: 'space-between' }}
    >
      {box.width > 0 ? (
        <>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: unit * 0.4 }}>
            <Text weight="semibold" numberOfLines={1} style={{ fontSize: small * 1.1, lineHeight: small * 1.35, flex: 1 }}>
              {seg.name}
            </Text>
            <Text color="secondary" tabular style={{ fontSize: small, lineHeight: small * 1.3 }}>
              {snap.index + 1}/{planLength}
            </Text>
          </View>
          <Text
            tabular
            center
            numberOfLines={1}
            adjustsFontSizeToFit
            style={{ fontFamily: fonts.light, fontSize: timeSize, lineHeight: timeSize * 1.15, letterSpacing: -1, color: snap.paused ? c.secondary : c.text }}
          >
            {snap.paused ? 'II ' : ''}
            {formatClock(snap.segRemainingMs / 1000)}
          </Text>
          <Text color="secondary" center tabular numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: small, lineHeight: small * 1.3 }}>
            {seg.rpm[0]}–{seg.rpm[1]} rpm · R{seg.resistance} · {seg.position === 'standing' ? '↑ Stand' : '↓ Sit'}
          </Text>
        </>
      ) : null}
      <View style={{ height: 3, borderRadius: 2, backgroundColor: c.fill, marginTop: 4 }}>
        <View style={{ height: 3, borderRadius: 2, backgroundColor: c.accent, width: `${snap.segProgress * 100}%` }} />
      </View>
    </View>
  );
}

function RoundButton({ icon, onPress, size = 64, primary, label }: { icon: IconName; onPress: () => void; size?: number; primary?: boolean; label?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: space(1.5) }}>
      <Tap
        haptic="medium"
        onPress={onPress}
        style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: primary ? c.accent : c.fill }}
      >
        <Icon name={icon} size={size * 0.4} color={primary ? '#fff' : c.text} />
      </Tap>
      {label ? (
        <Text variant="caption" color="secondary">
          {label}
        </Text>
      ) : null}
    </View>
  );
}

const AWAKE_TAG = 'cadence-ride';

export default function SessionScreen() {
  const keepAwake = useSettings((s) => s.keepAwake);
  useEffect(() => {
    if (!keepAwake) return;
    void activateKeepAwakeAsync(AWAKE_TAG);
    return () => void deactivateKeepAwake(AWAKE_TAG);
  }, [keepAwake]);
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const inPip = Native.usePipMode();
  const active = useSession((s) => s.active);
  const { togglePause, skip, stop, toggleCues } = useSession.getState();
  const cueMode = useSettings((s) => s.cueMode);

  // Session ended without being saved (too short) → back to plans. Saved sessions are routed
  // to their summary by the root layout.
  useEffect(() => {
    if (!active && useSession.getState().lastSavedId == null) router.replace('/');
  }, [active]);

  if (!active) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  const { snap, engine } = active;

  if (inPip) return <PipView snap={snap} planLength={engine.segments.length} />;

  const ring = Math.min(width - space(16), 320);
  const seg = snap.segment;

  const confirmStop = () =>
    Alert.alert('End session?', snap.planElapsedMs < 60_000 ? 'Rides under a minute are not saved.' : 'Your ride so far will be saved to History.', [
      { text: 'Keep riding', style: 'cancel' },
      { text: 'End', style: 'destructive', onPress: stop },
    ]);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + space(2), paddingBottom: insets.bottom + space(4), paddingHorizontal: space(5) }}>
      {/* Top bar */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Tap onPress={() => router.navigate('/')} hitSlop={10} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.fill, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="down" size={20} />
        </Tap>
        <View style={{ alignItems: 'center' }}>
          <Text variant="headline">{active.planName}</Text>
          <Text variant="caption" color="secondary" tabular>
            Segment {snap.index + 1} of {engine.segments.length}
          </Text>
        </View>
        {Native.isPipSupported() ? (
          <Tap onPress={Native.enterPip} hitSlop={10} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.fill, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="pip" size={18} />
          </Tap>
        ) : (
          <View style={{ width: 36 }} />
        )}
      </View>

      {/* Ring */}
      <View style={{ alignItems: 'center', justifyContent: 'center', marginTop: space(6) }}>
        <ProgressRing
          size={ring}
          stroke={12}
          progress={snap.segProgress}
          runMs={snap.paused ? 0 : snap.segRemainingMs}
          syncKey={`${snap.index}|${snap.paused}|${engine.skips.length}|${engine.pausedMs}`}
        />
        <View style={{ position: 'absolute', alignItems: 'center' }}>
          <Text variant="title2" style={{ marginBottom: space(1) }}>
            {seg.name}
          </Text>
          <Text tabular style={{ fontFamily: fonts.light, fontSize: ring * 0.24, letterSpacing: -2, lineHeight: ring * 0.28, color: snap.paused ? c.secondary : c.text }}>
            {formatClock(snap.segRemainingMs / 1000)}
          </Text>
          <Text variant="footnote" color="secondary" tabular>
            {snap.paused ? 'Paused' : `${formatClock(snap.totalRemainingMs / 1000)} left in ride`}
          </Text>
        </View>
      </View>

      {/* Metrics */}
      <View style={{ flexDirection: 'row', gap: space(2), marginTop: space(6) }}>
        <MetricPill label="RPM" value={`${seg.rpm[0]}–${seg.rpm[1]}`} />
        <MetricPill label="Resistance" value={String(seg.resistance)} />
        <MetricPill label="Position" value={posLabel(seg.position)} />
      </View>

      {/* Up next + timeline */}
      <Card style={{ marginTop: space(3) }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: space(3) }}>
          <Text variant="footnote" color="secondary" numberOfLines={1} style={{ flex: 1 }}>
            {snap.next
              ? `Next  ·  ${snap.next.name} ${formatClock(snap.next.seconds)} · R${snap.next.resistance} · ${posLabel(snap.next.position)}`
              : 'Last segment — finish strong'}
          </Text>
        </View>
        <IntensityStrip segments={engine.segments} width={width - space(18)} height={28} progress={snap.progress} activeIndex={snap.index} />
      </Card>

      <View style={{ flex: 1 }} />

      {/* Controls */}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-around' }}>
        <RoundButton icon={cueMode === 'voice' ? 'voice' : 'quiet'} label={cueMode === 'voice' ? 'Voice' : 'Quiet'} onPress={toggleCues} size={56} />
        <RoundButton icon={snap.paused ? 'play' : 'pause'} onPress={togglePause} size={84} primary />
        <RoundButton icon="skip" label="Skip" onPress={skip} size={56} />
      </View>
      <Tap onPress={confirmStop} style={{ alignSelf: 'center', marginTop: space(4), padding: space(2) }}>
        <Text color="danger" weight="medium">
          End session
        </Text>
      </Tap>
    </View>
  );
}
