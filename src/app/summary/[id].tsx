import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { deleteSession, getSession, setEffort } from '../../db/sessions';
import { formatClock, formatDuration } from '../../lib/scale';
import { Icon } from '../../ui/Icon';
import { Button, Card, LargeHeader, MetricPill, Screen, SectionTitle } from '../../ui/Layout';
import { Tap } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { space, useTheme } from '../../ui/theme';

const EFFORT_LABELS = ['Easy', 'Moderate', 'Hard', 'Very hard', 'All out'];

export default function SummaryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const [row, setRow] = useState(() => getSession(Number(id)));

  if (!row) {
    return (
      <Screen>
        <LargeHeader title="Ride not found" back />
      </Screen>
    );
  }

  const date = new Date(row.startedAt);
  const rate = (e: number) => {
    const next = row.effort === e ? null : e;
    setEffort(row.id, next);
    setRow({ ...row, effort: next });
  };

  return (
    <Screen>
      <LargeHeader
        title={row.completed ? 'Ride complete' : 'Ride saved'}
        subtitle={`${row.planName} · ${date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}, ${date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`}
        right={
          <Tap onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={10}>
            <Text color="accent" weight="semibold">
              Done
            </Text>
          </Tap>
        }
      />

      <Card style={{ alignItems: 'center', paddingVertical: space(6) }}>
        <Icon name={row.completed ? 'check' : 'bike'} size={36} color={c.accent} />
        <Text tabular style={{ fontSize: 56, lineHeight: 66, fontFamily: 'Inter_300Light', letterSpacing: -2, color: c.text, marginTop: space(2) }}>
          {formatClock(row.activeSec)}
        </Text>
        <Text variant="footnote" color="secondary">
          of {formatDuration(row.plannedSec)} planned
        </Text>
      </Card>

      <View style={{ flexDirection: 'row', gap: space(2), marginTop: space(3) }}>
        <MetricPill label="Segments" value={`${row.segmentsDone}/${row.segmentsTotal}`} />
        <MetricPill label="Standing" value={formatClock(row.standingSec)} />
      </View>
      <View style={{ flexDirection: 'row', gap: space(2), marginTop: space(2) }}>
        <MetricPill label="Avg resistance" value={row.avgResistance.toFixed(1)} />
        <MetricPill label="Avg cadence" value={`${Math.round(row.avgRpm)}`} />
      </View>

      <SectionTitle>How hard was it?</SectionTitle>
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {[1, 2, 3, 4, 5].map((e) => {
            const on = row.effort === e;
            return (
              <Tap
                key={e}
                haptic="select"
                onPress={() => rate(e)}
                style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.accent : c.fill }}
              >
                <Text variant="headline" color={on ? 'onAccent' : 'text'}>
                  {e}
                </Text>
              </Tap>
            );
          })}
        </View>
        <Text variant="footnote" color="secondary" center style={{ marginTop: space(3) }}>
          {row.effort ? EFFORT_LABELS[row.effort - 1] : 'Tap to rate your effort'}
        </Text>
      </Card>

      <Button
        title="Delete ride"
        kind="danger"
        style={{ marginTop: space(8) }}
        onPress={() =>
          Alert.alert('Delete this ride?', 'It will be removed from your history and stats.', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Delete',
              style: 'destructive',
              onPress: () => {
                deleteSession(row.id);
                if (router.canGoBack()) router.back();
                else router.replace('/');
              },
            },
          ])
        }
      />
    </Screen>
  );
}
