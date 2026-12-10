import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DURATION_OPTIONS } from '../../data/presets';
import { deletePlan, getPlan, savePlan } from '../../db/plans';
import { newSeed, RANDOM_PLAN_ID, randomSegments } from '../../lib/random';
import { formatClock, scalePlan, totalSeconds } from '../../lib/scale';
import { uid } from '../../lib/types';
import { useSession } from '../../store/session';
import { useSettings } from '../../store/settings';
import { IntensityStrip } from '../../ui/Charts';
import { Icon } from '../../ui/Icon';
import { RiderFigure } from '../../ui/RiderFigure';
import { Button, Card, LargeHeader, Row, Screen, SectionTitle, SegmentedControl, Stepper } from '../../ui/Layout';
import { Tap } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { space, useTheme } from '../../ui/theme';

const CUSTOM = -1;

export default function SetupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const plan = useMemo(() => getPlan(id), [id]);
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const lastMinutes = useSettings((s) => s.lastMinutes);
  const setSettings = useSettings((s) => s.set);
  const cueMode = useSettings((s) => s.cueMode);
  const start = useSession((s) => s.start);

  const [minutes, setMinutes] = useState(lastMinutes);
  const [choice, setChoice] = useState<number>(DURATION_OPTIONS.includes(lastMinutes) ? lastMinutes : CUSTOM);

  const isRandom = id === RANDOM_PLAN_ID;
  const [seed, setSeed] = useState(newSeed);
  const segments = useMemo(() => (!plan ? [] : isRandom ? randomSegments(seed, minutes) : scalePlan(plan, minutes)), [plan, minutes, isRandom, seed]);

  if (!plan) {
    return (
      <Screen>
        <LargeHeader title="Plan not found" back />
      </Screen>
    );
  }

  const onStart = () => {
    setSettings({ lastMinutes: minutes });
    start(plan, segments);
    router.replace('/session');
  };

  const saveRandom = () => {
    const copy = { id: uid(), name: `Random ${minutes}′ ${new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`, description: 'Saved from a random ride.', segments, isPreset: false };
    savePlan(copy);
    router.replace(`/setup/${copy.id}`);
  };

  const editRight = isRandom ? (
    <Tap hitSlop={10} onPress={() => setSeed(newSeed())} style={{ flexDirection: 'row', alignItems: 'center', gap: space(1) }}>
      <Icon name="shuffle" size={18} color={c.accent} />
      <Text color="accent">Shuffle</Text>
    </Tap>
  ) : (
    <Tap
      hitSlop={10}
      onPress={() => {
        if (plan.isPreset) {
          const copy = { ...plan, id: uid(), name: `${plan.name} (copy)`, isPreset: false };
          savePlan(copy);
          router.replace(`/editor/${copy.id}`);
        } else {
          router.push(`/editor/${plan.id}`);
        }
      }}
    >
      <Text color="accent">{plan.isPreset ? 'Duplicate' : 'Edit'}</Text>
    </Tap>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen>
        <LargeHeader title={plan.name} subtitle={plan.description} back="Plans" right={editRight} />

        <SectionTitle>Session length</SectionTitle>
        <SegmentedControl
          options={[...DURATION_OPTIONS, CUSTOM]}
          value={choice}
          format={(v) => (v === CUSTOM ? 'Custom' : `${v}′`)}
          onChange={(v) => {
            setChoice(v);
            if (v !== CUSTOM) setMinutes(v);
          }}
        />
        {choice === CUSTOM ? (
          <Card style={{ marginTop: space(3), paddingVertical: space(1) }}>
            <Stepper label="Minutes" value={minutes} onChange={setMinutes} step={5} min={10} max={180} format={(v) => `${v} min`} />
          </Card>
        ) : null}

        <Card style={{ marginTop: space(4) }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: space(3) }}>
            <Text variant="footnote" color="secondary">
              {segments.length} segments
            </Text>
            <Text variant="footnote" color="secondary" tabular>
              {formatClock(totalSeconds(segments))}
            </Text>
          </View>
          <IntensityStrip segments={segments} width={width - space(16)} height={56} />
        </Card>

        <SectionTitle>Segments</SectionTitle>
        <Card padded={false}>
          {segments.map((s, i) => (
            <Row
              key={s.id}
              title={s.name}
              subtitle={`${s.rpm[0]}–${s.rpm[1]} RPM · R${s.resistance} · ${s.position === 'standing' ? 'Standing' : 'Seated'}`}
              value={formatClock(s.seconds)}
              last={i === segments.length - 1}
              left={
                <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                  <RiderFigure position={s.position} size={24} />
                </View>
              }
            />
          ))}
        </Card>

        {isRandom ? (
          <Button title="Save as my plan" kind="secondary" style={{ marginTop: space(6) }} onPress={saveRandom} />
        ) : null}

        {!plan.isPreset ? (
          <Button
            title="Delete plan"
            kind="danger"
            style={{ marginTop: space(6) }}
            onPress={() =>
              Alert.alert('Delete plan?', `“${plan.name}” will be removed. Your ride history stays.`, [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete',
                  style: 'destructive',
                  onPress: () => {
                    deletePlan(plan.id);
                    router.back();
                  },
                },
              ])
            }
          />
        ) : null}
      </Screen>

      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          paddingHorizontal: space(4),
          paddingTop: space(3),
          paddingBottom: Math.max(insets.bottom, space(3)) + space(3),
          backgroundColor: c.bg,
          borderTopWidth: 0.5,
          borderTopColor: c.separator,
        }}
      >
        <Button
          title={`Start · ${minutes} min`}
          onPress={onStart}
          icon={<Icon name="play" color="#fff" size={20} />}
          style={{ shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 12, elevation: 6 }}
        />
        <Text variant="caption" color="secondary" center style={{ marginTop: space(2) }}>
          Cues: {cueMode === 'voice' ? 'Voice announcements' : 'Beep + vibration'}
        </Text>
      </View>
    </View>
  );
}
