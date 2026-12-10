import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { RANDOM_PLAN_ID } from '../../lib/random';
import { PRESETS } from '../../data/presets';
import { listCustomPlans, onPlansChanged } from '../../db/plans';
import { listSessions, onSessionsChanged } from '../../db/sessions';
import { formatClock, formatDuration, totalSeconds } from '../../lib/scale';
import { startOfDay, startOfWeek, streaks, type SessionRow } from '../../lib/stats';
import type { Plan } from '../../lib/types';
import { planEffort, type PlanEffort } from '../../lib/zones';
import { useSession } from '../../store/session';
import { IntensityStrip } from '../../ui/Charts';
import { Icon } from '../../ui/Icon';
import { Card, LargeHeader, Screen, SectionTitle } from '../../ui/Layout';
import { Tap } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { space, useTheme } from '../../ui/theme';

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function greeting(now: Date) {
  const h = now.getHours();
  const part = h < 5 ? 'Late-night ride?' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const date = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  return `${part} · ${date}`;
}

/** Recent rides plus the time they were read; re-read on change and whenever the tab is shown. */
function useRides() {
  const read = () => ({ rows: listSessions(400), now: Date.now() });
  const [data, setData] = useState(read);
  useEffect(() => onSessionsChanged(() => setData(read())), []);
  useFocusEffect(useCallback(() => setData(read()), []));
  return data;
}

function Chip({ label, tone }: { label: string; tone?: PlanEffort }) {
  const { c } = useTheme();
  const colors = tone === 'Hard' ? [c.warnSoft, c.warn] : tone === 'Easy' ? [c.easeSoft, c.ease] : tone ? [c.accentSoft, c.accent] : [c.fill, c.secondary];
  return (
    <View style={{ backgroundColor: colors[0], borderRadius: 8, paddingHorizontal: space(2), paddingVertical: 3 }}>
      <Text variant="caption" weight="semibold" tabular style={{ color: colors[1] }}>
        {label}
      </Text>
    </View>
  );
}

function PlanCard({ plan }: { plan: Plan }) {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const effort = planEffort(plan.segments);
  return (
    <Tap onPress={() => router.push(`/setup/${plan.id}`)} haptic="select" style={{ marginBottom: space(3) }}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text variant="headline" numberOfLines={1} style={{ flex: 1 }}>
            {plan.name}
          </Text>
          <Icon name="chevron" size={16} color={c.tertiary} />
        </View>
        <View style={{ flexDirection: 'row', gap: space(1.5), marginTop: space(2) }}>
          <Chip label={formatDuration(totalSeconds(plan.segments))} />
          <Chip label={`${plan.segments.length} blocks`} />
          <Chip label={effort} tone={effort} />
        </View>
        {plan.description ? (
          <Text variant="footnote" color="secondary" numberOfLines={1} style={{ marginTop: space(2) }}>
            {plan.description}
          </Text>
        ) : null}
        <View style={{ marginTop: space(3) }}>
          <IntensityStrip segments={plan.segments} width={width - space(16)} height={26} />
        </View>
      </Card>
    </Tap>
  );
}

function QuickStart() {
  const { c } = useTheme();
  return (
    <Tap onPress={() => router.push(`/setup/${RANDOM_PLAN_ID}`)} haptic="medium" style={{ marginTop: space(4) }}>
      <View style={{ backgroundColor: c.accent, borderRadius: 20, padding: space(5), overflow: 'hidden' }}>
        {/* Soft decorative rings */}
        <View style={{ position: 'absolute', right: -40, top: -40, width: 160, height: 160, borderRadius: 80, borderWidth: 18, borderColor: 'rgba(255,255,255,0.10)' }} />
        <View style={{ position: 'absolute', right: 30, bottom: -60, width: 110, height: 110, borderRadius: 55, borderWidth: 12, borderColor: 'rgba(255,255,255,0.08)' }} />
        <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="shuffle" color="#fff" />
        </View>
        <Text variant="title2" color="onAccent" style={{ marginTop: space(4) }}>
          Surprise ride
        </Text>
        <Text variant="subhead" color="onAccent" style={{ opacity: 0.85, marginTop: 2 }}>
          A new mix of climbs, sprints and tempo every time
        </Text>
        <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: space(1), marginTop: space(4), backgroundColor: '#fff', borderRadius: 999, paddingVertical: space(2), paddingLeft: space(4), paddingRight: space(3) }}>
          <Text weight="semibold" style={{ color: c.accent }}>
            Start
          </Text>
          <Icon name="chevron" size={16} color={c.accent} />
        </View>
      </View>
    </Tap>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text variant="title2" tabular>
        {value}
      </Text>
      <Text variant="caption" color="secondary">
        {label}
      </Text>
    </View>
  );
}

function WeekCard({ rows, now }: { rows: SessionRow[]; now: number }) {
  const { c } = useTheme();
  const weekStart = startOfWeek(now);
  const week = rows.filter((r) => r.startedAt >= weekStart);
  const minutes = Math.round(week.reduce((a, r) => a + r.activeSec, 0) / 60);
  const rideDays = new Set(week.map((r) => startOfDay(r.startedAt)));
  const today = startOfDay(now);
  const streak = streaks(rows, now).current;
  // Monday..Sunday of this week, by calendar day (DST-safe).
  const days = DAY_LETTERS.map((_, i) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + i);
    return d.getTime();
  });
  return (
    <Card style={{ marginTop: space(4) }}>
      <Text variant="footnote" color="secondary" style={{ textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: space(3) }}>
        This week
      </Text>
      <View style={{ flexDirection: 'row' }}>
        <Stat value={String(week.length)} label={week.length === 1 ? 'ride' : 'rides'} />
        <Stat value={String(minutes)} label="minutes" />
        <Stat value={String(streak)} label={streak === 1 ? 'day streak' : 'days streak'} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: space(4) }}>
        {days.map((d, i) => {
          const rode = rideDays.has(d);
          const isToday = d === today;
          return (
            <View key={d} style={{ alignItems: 'center', gap: space(1) }}>
              <View
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 15,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: rode ? c.accent : c.fill,
                  borderWidth: isToday && !rode ? 1.5 : 0,
                  borderColor: c.accent,
                }}
              >
                {rode ? <Icon name="check" size={16} color="#fff" /> : null}
              </View>
              <Text variant="caption" color={isToday ? 'accent' : 'tertiary'} weight={isToday ? 'semibold' : undefined}>
                {DAY_LETTERS[i]}
              </Text>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

function ActiveBanner() {
  const active = useSession((s) => s.active);
  const { c } = useTheme();
  if (!active) return null;
  const { snap } = active;
  return (
    <Tap onPress={() => router.push('/session')} style={{ marginTop: space(4) }}>
      <View style={{ backgroundColor: c.card, borderRadius: 20, padding: space(4), borderWidth: 1.5, borderColor: c.accent }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
          <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={snap.paused ? 'pause' : 'bike'} color="#fff" size={20} />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="headline" numberOfLines={1}>
              {active.planName} {snap.paused ? 'paused' : 'in progress'}
            </Text>
            <Text variant="footnote" color="secondary" tabular numberOfLines={1}>
              {snap.segment.name} · {formatClock(snap.totalRemainingMs / 1000)} left
            </Text>
          </View>
          <Icon name="chevron" color={c.tertiary} size={18} />
        </View>
        <View style={{ height: 4, borderRadius: 2, backgroundColor: c.fill, marginTop: space(3), overflow: 'hidden' }}>
          <View style={{ width: `${Math.round(snap.progress * 100)}%`, height: 4, backgroundColor: c.accent }} />
        </View>
      </View>
    </Tap>
  );
}

export default function PlansScreen() {
  const [custom, setCustom] = useState<Plan[]>(() => listCustomPlans());
  useEffect(() => onPlansChanged(() => setCustom(listCustomPlans())), []);
  const { rows, now } = useRides();
  const { c } = useTheme();

  return (
    <Screen>
      <LargeHeader title="Ride" subtitle={greeting(new Date(now))} />
      <ActiveBanner />
      <QuickStart />
      <WeekCard rows={rows} now={now} />

      <SectionTitle>Training plans</SectionTitle>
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
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space(3), borderWidth: 1, borderStyle: 'dashed', borderColor: c.separator, backgroundColor: 'transparent' }}>
            <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="plus" size={20} color={c.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="subhead" weight="semibold">
                Create your own plan
              </Text>
              <Text variant="footnote" color="secondary">
                Build blocks with your own cadence and resistance
              </Text>
            </View>
          </Card>
        </Tap>
      ) : (
        custom.map((p) => <PlanCard key={p.id} plan={p} />)
      )}
    </Screen>
  );
}
