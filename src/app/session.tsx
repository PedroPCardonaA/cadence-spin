import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Native from '../../modules/spin-pip';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { isChangeWindow, type Snapshot } from '../lib/engine';
import { formatClock } from '../lib/scale';
import type { Segment } from '../lib/types';
import { hrZone } from '../lib/zones';
import { useSession } from '../store/session';
import { useSettings } from '../store/settings';
import { CadenceRing } from '../ui/CadenceRing';
import { ChangeAlert } from '../ui/ChangeAlert';
import { IntensityStrip } from '../ui/Charts';
import { Icon, type IconName } from '../ui/Icon';
import { Card, MetricPill } from '../ui/Layout';
import { RiderFigure } from '../ui/RiderFigure';
import { Tap } from '../ui/Pressable';
import { Text } from '../ui/Text';
import { fonts, space, useTheme } from '../ui/theme';


const posLabel = (p: string) => (p === 'standing' ? 'Standing' : 'Seated');
const cadenceOf = (seg: Segment) => (seg.rpm[0] + seg.rpm[1]) / 2;
const ringSync = (snap: Snapshot, a: { skips: unknown[]; pausedMs: number }) => `${snap.index}|${snap.paused}|${a.skips.length}|${a.pausedMs}`;

/**
 * Compact layout shown inside the floating Picture-in-Picture window (4:3): the timer ring with
 * the pedal marker on the left; resistance, position and HR zone (or the change alert) on the right.
 */
function PipView({ snap, syncKey }: { snap: Snapshot; syncKey: string }) {
  const { c } = useTheme();
  // Size from the view's measured size: window dimensions can lag behind PiP resizes.
  const [box, setBox] = useState({ width: 0, height: 0 });
  const seg = snap.segment;
  const pad = Math.max(6, box.height * 0.06);
  const ring = Math.max(0, Math.min(box.height - pad * 2, box.width * 0.55));
  const colW = box.width - ring - pad * 3;
  const unit = Math.max(0.35, Math.min(colW / 80, box.height / 130));
  const zone = hrZone(seg);
  const alert = isChangeWindow(snap);
  return (
    <View
      onLayout={(e) => setBox({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
      style={{ flex: 1, backgroundColor: c.bg, flexDirection: 'row', alignItems: 'center', padding: pad, gap: pad }}
    >
      {box.width > 0 ? (
        <>
          <CadenceRing
            size={ring}
            stroke={Math.max(3, ring * 0.05)}
            progress={snap.segProgress}
            runMs={snap.paused ? 0 : snap.segRemainingMs}
            syncKey={syncKey}
            rpm={cadenceOf(seg)}
            running={!snap.paused}
            alert={alert}
          >
            <Text
              tabular
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{ fontFamily: fonts.light, fontSize: ring * 0.22, lineHeight: ring * 0.27, letterSpacing: -1, color: snap.paused ? c.secondary : c.text }}
            >
              {formatClock(snap.segRemainingMs / 1000)}
            </Text>
            <Text color="secondary" tabular numberOfLines={1} style={{ fontSize: Math.max(8, ring * 0.075), lineHeight: Math.max(10, ring * 0.095) }}>
              {snap.paused ? 'Paused' : `${seg.rpm[0]}–${seg.rpm[1]} rpm`}
            </Text>
          </CadenceRing>
          <View style={{ flex: 1, height: ring, justifyContent: 'center' }}>
            {alert && snap.next ? (
              <ChangeAlert current={seg} next={snap.next} remainingMs={snap.segRemainingMs} compact unit={unit * 0.75} />
            ) : (
              <View style={{ gap: 4 * unit }}>
                <Text weight="semibold" numberOfLines={1} style={{ fontSize: 13 * unit, lineHeight: 16 * unit }}>
                  {seg.name}
                </Text>
                <Text tabular weight="bold" numberOfLines={1} style={{ fontSize: 30 * unit, lineHeight: 34 * unit }}>
                  R{seg.resistance}
                </Text>
                <RiderFigure position={seg.position} size={38 * unit} />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 * unit }}>
                  <Icon name="heart" size={13 * unit} color={c.danger} />
                  <Text tabular weight="semibold" style={{ fontSize: 13 * unit, lineHeight: 16 * unit }}>
                    Z{zone.zone}
                  </Text>
                </View>
              </View>
            )}
          </View>
        </>
      ) : null}
    </View>
  );
}

/** A metric box whose value is a custom element (figure, icon + text). */
function FigurePill({ label, children }: { label: string; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.fill, borderRadius: 12, paddingVertical: space(2.5), paddingHorizontal: space(2), alignItems: 'center', justifyContent: 'center' }}>
      {children}
      <Text variant="caption" color="secondary" numberOfLines={1} adjustsFontSizeToFit style={{ marginTop: 2 }}>
        {label}
      </Text>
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
  const { width, height } = useWindowDimensions();
  const inPip = Native.usePipMode();
  const active = useSession((s) => s.active);
  const { togglePause, skip, stop, toggleCues } = useSession.getState();
  const cueMode = useSettings((s) => s.cueMode);
  // Space left for the ring once everything else is laid out; the ring shrinks to fit it so the
  // controls and End session never get pushed under the navigation bar.
  const [ringBox, setRingBox] = useState<{ w: number; h: number } | null>(null);

  // Session ended without being saved (too short) → back to plans. Saved sessions are routed
  // to their summary by the root layout.
  useEffect(() => {
    if (!active && useSession.getState().lastSavedId == null) router.replace('/');
  }, [active]);

  if (!active) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  const { snap, engine } = active;

  const syncKey = ringSync(snap, engine);
  if (inPip) return <PipView snap={snap} syncKey={syncKey} />;

  const compact = height < 760;
  // Before the first measurement (and right after a resize) use the space left by everything
  // else on screen, so the first frame never pushes the controls off the bottom.
  const estimate = height - insets.top - insets.bottom - (compact ? 440 : 500);
  const ring = Math.max(130, Math.min(width - space(12), 340, ringBox ? Math.min(ringBox.w, ringBox.h) : estimate));
  // Text inside the ring scales with it so it never collides with the ring on short screens.
  const nameSize = Math.round(Math.min(22, Math.max(15, ring * 0.075)));
  const rpmSize = Math.round(Math.min(15, Math.max(12, ring * 0.05)));
  const seg = snap.segment;
  const zone = hrZone(seg);
  const alert = isChangeWindow(snap);

  const confirmStop = () =>
    Alert.alert('End session?', snap.planElapsedMs < 60_000 ? 'Rides under a minute are not saved.' : 'Your ride so far will be saved to History.', [
      { text: 'Keep riding', style: 'cancel' },
      { text: 'End', style: 'destructive', onPress: stop },
    ]);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + space(2), paddingBottom: Math.max(insets.bottom, space(4)) + space(3), paddingHorizontal: space(5) }}>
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

      {/* Ring with the pedal-tempo marker */}
      <View
        style={{ flex: 1, minHeight: 130, alignItems: 'center', justifyContent: 'center', marginTop: space(compact ? 2 : 4) }}
        onLayout={(e) => {
          const { width: w, height: h } = e.nativeEvent.layout;
          if (!ringBox || Math.abs(ringBox.w - w) > 1 || Math.abs(ringBox.h - h) > 1) setRingBox({ w, h });
        }}
      >
        <CadenceRing
          size={ring}
          stroke={12}
          progress={snap.segProgress}
          runMs={snap.paused ? 0 : snap.segRemainingMs}
          syncKey={syncKey}
          rpm={cadenceOf(seg)}
          running={!snap.paused}
          alert={alert}
        >
          <Text variant="title2" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: nameSize, lineHeight: nameSize * 1.25, maxWidth: ring * 0.62, marginBottom: space(0.5) }}>
            {seg.name}
          </Text>
          <Text tabular style={{ fontFamily: fonts.light, fontSize: ring * 0.21, letterSpacing: -2, lineHeight: ring * 0.25, color: snap.paused ? c.secondary : c.text }}>
            {formatClock(snap.segRemainingMs / 1000)}
          </Text>
          <Text variant="subhead" weight="semibold" color="accent" tabular style={{ fontSize: rpmSize, lineHeight: rpmSize * 1.3 }}>
            {seg.rpm[0]}–{seg.rpm[1]} rpm
          </Text>
          {snap.paused ? (
            <Text variant="footnote" color="secondary">
              Paused
            </Text>
          ) : null}
        </CadenceRing>
      </View>

      {/* Metrics, replaced by the change alert in the last seconds of a segment */}
      <View style={{ height: compact ? 84 : 96, marginTop: space(compact ? 3 : 4) }}>
        {alert && snap.next ? (
          <Animated.View key={`alert-${snap.index}`} entering={FadeInDown.duration(250)} exiting={FadeOut.duration(200)} style={{ flex: 1 }}>
            <ChangeAlert current={seg} next={snap.next} remainingMs={snap.segRemainingMs} />
          </Animated.View>
        ) : (
          <Animated.View key="metrics" entering={FadeIn.duration(250)} style={{ flex: 1, flexDirection: 'row', gap: space(2) }}>
            <MetricPill label="Resistance" value={String(seg.resistance)} />
            <FigurePill label={`${zone.pct[0]}–${zone.pct[1]}% max HR`}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(1) }}>
                <Icon name="heart" size={18} color={c.danger} />
                <Text variant="title2" tabular>
                  Z{zone.zone}
                </Text>
              </View>
            </FigurePill>
            <FigurePill label={posLabel(seg.position)}>
              <RiderFigure position={seg.position} size={44} />
            </FigurePill>
          </Animated.View>
        )}
      </View>

      {/* Up next + timeline */}
      {/* Ride map: whole-ride progress with the active segment */}
      <Card style={{ marginTop: space(3), paddingVertical: space(compact ? 3 : 4) }}>
        <Text variant="footnote" color="secondary" numberOfLines={1} style={{ marginBottom: space(2) }}>
          {snap.next
            ? `Next  ·  ${snap.next.name} ${formatClock(snap.next.seconds)} · R${snap.next.resistance} · ${posLabel(snap.next.position)}`
            : 'Last segment — finish strong'}
        </Text>
        <IntensityStrip segments={engine.segments} width={width - space(18)} height={compact ? 24 : 28} progress={snap.progress} activeIndex={snap.index} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: space(2) }}>
          <Text variant="caption" color="secondary" tabular style={{ flex: 1 }}>
            {formatClock(snap.planElapsedMs / 1000)} done
          </Text>
          <Text variant="caption" weight="semibold" tabular>
            {Math.floor(snap.progress * 100)}%
          </Text>
          <Text variant="caption" color="secondary" tabular style={{ flex: 1, textAlign: 'right' }}>
            {formatClock(snap.totalRemainingMs / 1000)} left
          </Text>
        </View>
      </Card>

      {/* Controls */}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-around', marginTop: space(compact ? 3 : 5) }}>
        <RoundButton icon={cueMode === 'voice' ? 'voice' : 'quiet'} label={cueMode === 'voice' ? 'Voice' : 'Quiet'} onPress={toggleCues} size={56} />
        <RoundButton icon={snap.paused ? 'play' : 'pause'} onPress={togglePause} size={compact ? 72 : 84} primary />
        <RoundButton icon="skip" label="Skip" onPress={skip} size={56} />
      </View>
      <Tap
        haptic="medium"
        onPress={confirmStop}
        style={{ alignSelf: 'center', marginTop: space(compact ? 3 : 4), height: 44, paddingHorizontal: space(6), borderRadius: 22, backgroundColor: c.dangerSoft, flexDirection: 'row', alignItems: 'center', gap: space(2) }}
      >
        <Icon name="stop" size={16} color={c.danger} />
        <Text color="danger" weight="semibold">
          End session
        </Text>
      </Tap>
    </View>
  );
}
