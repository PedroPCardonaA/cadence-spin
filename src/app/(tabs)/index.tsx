import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Platform, View, useWindowDimensions } from 'react-native';
import Constants from 'expo-constants';
import * as IntentLauncher from 'expo-intent-launcher';
import { RANDOM_PLAN, RANDOM_PLAN_ID } from '../../lib/random';
import { PRESETS } from '../../data/presets';
import { listCustomPlans, onPlansChanged } from '../../db/plans';
import { formatDuration, totalSeconds } from '../../lib/scale';
import type { Plan } from '../../lib/types';
import { useSession } from '../../store/session';
import { useSettings } from '../../store/settings';
import { IntensityStrip } from '../../ui/Charts';
import { Icon } from '../../ui/Icon';
import { Button, Card, LargeHeader, Screen, SectionTitle } from '../../ui/Layout';
import { Tap } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { space, useTheme } from '../../ui/theme';

function PlanCard({ plan }: { plan: Plan }) {
  const { width } = useWindowDimensions();
  return (
    <Tap onPress={() => router.push(`/setup/${plan.id}`)} haptic="select" style={{ marginBottom: space(3) }}>
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ flex: 1, paddingRight: space(3) }}>
            <Text variant="headline">{plan.name}</Text>
            {plan.description ? (
              <Text variant="footnote" color="secondary" numberOfLines={2} style={{ marginTop: 2 }}>
                {plan.description}
              </Text>
            ) : null}
          </View>
          <Text variant="footnote" color="secondary" tabular>
            {formatDuration(totalSeconds(plan.segments))} base
          </Text>
        </View>
        <View style={{ marginTop: space(4) }}>
          <IntensityStrip segments={plan.segments} width={width - space(16)} height={30} />
        </View>
      </Card>
    </Tap>
  );
}

function RandomCard() {
  const { c } = useTheme();
  return (
    <Tap onPress={() => router.push(`/setup/${RANDOM_PLAN_ID}`)} haptic="select" style={{ marginBottom: space(3) }}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
        <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="shuffle" color={c.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="headline">{RANDOM_PLAN.name}</Text>
          <Text variant="footnote" color="secondary" numberOfLines={2} style={{ marginTop: 2 }}>
            A new mix of climbs, sprints and tempo every time
          </Text>
        </View>
        <Icon name="chevron" size={18} color={c.tertiary} />
      </Card>
    </Tap>
  );
}

function ActiveBanner() {
  const { c } = useTheme();
  const active = useSession((s) => s.active);
  if (!active) return null;
  return (
    <Tap onPress={() => router.push('/session')} style={{ marginBottom: space(4) }}>
      <View style={{ backgroundColor: c.accent, borderRadius: 16, padding: space(4), flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
        <Icon name="bike" color="#fff" />
        <View style={{ flex: 1 }}>
          <Text variant="headline" color="onAccent">
            {active.planName} in progress
          </Text>
          <Text variant="footnote" color="onAccent" style={{ opacity: 0.85 }}>
            {active.snap.segment.name} · tap to return
          </Text>
        </View>
        <Icon name="chevron" color="#fff" />
      </View>
    </Tap>
  );
}

function BatteryTip() {
  const onboarded = useSettings((s) => s.onboarded);
  const set = useSettings((s) => s.set);
  if (onboarded || Platform.OS !== 'android') return null;
  return (
    <Card style={{ marginBottom: space(4) }}>
      <Text variant="headline">Keep the timer running</Text>
      <Text variant="footnote" color="secondary" style={{ marginTop: space(1), marginBottom: space(3) }}>
        Samsung may pause apps in the background. Set Cadence’s battery usage to “Unrestricted” so the floating timer never stops while you’re in
        Spotify or YouTube.
      </Text>
      <View style={{ flexDirection: 'row', gap: space(2) }}>
        <Button
          title="Open settings"
          kind="secondary"
          style={{ flex: 1, height: 44 }}
          onPress={() => {
            IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.APPLICATION_DETAILS_SETTINGS, {
              data: `package:${Constants.expoConfig?.android?.package ?? 'com.cadence.spintimer'}`,
            }).catch(() => Linking.openSettings());
            set({ onboarded: true });
          }}
        />
        <Button title="Later" kind="plain" style={{ height: 44 }} onPress={() => set({ onboarded: true })} />
      </View>
    </Card>
  );
}

export default function PlansScreen() {
  const [custom, setCustom] = useState<Plan[]>(() => listCustomPlans());
  useEffect(() => onPlansChanged(() => setCustom(listCustomPlans())), []);
  const { c } = useTheme();

  return (
    <Screen>
      <LargeHeader title="Ride" subtitle="Pick a plan, choose your time, go." />
      <ActiveBanner />
      <BatteryTip />

      <SectionTitle>Training plans</SectionTitle>
      <RandomCard />
      {PRESETS.map((p) => (
        <PlanCard key={p.id} plan={p} />
      ))}

      <SectionTitle
        right={
          <Tap onPress={() => router.push('/editor/new')} hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Icon name="plus" size={18} color={c.accent} />
            <Text variant="subhead" color="accent">
              New
            </Text>
          </Tap>
        }
      >
        My plans
      </SectionTitle>
      {custom.length === 0 ? (
        <Tap onPress={() => router.push('/editor/new')}>
          <Card style={{ alignItems: 'center', paddingVertical: space(6), borderWidth: 1, borderStyle: 'dashed', borderColor: c.separator, backgroundColor: 'transparent' }}>
            <Icon name="plus" color={c.accent} />
            <Text variant="subhead" color="accent" style={{ marginTop: space(1) }}>
              Create your own plan
            </Text>
          </Card>
        </Tap>
      ) : (
        custom.map((p) => <PlanCard key={p.id} plan={p} />)
      )}
    </Screen>
  );
}
