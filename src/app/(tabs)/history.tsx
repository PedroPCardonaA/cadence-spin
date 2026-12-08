import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import { deleteSession, listSessions, onSessionsChanged } from '../../db/sessions';
import { formatClock } from '../../lib/scale';
import { dailyMinutes, groupByMonth, planBreakdown, resistanceTrend, streaks, totals, weeklyMinutes } from '../../lib/stats';
import { ActivityGrid, BarChart, HBarChart, Sparkline } from '../../ui/Charts';
import { Icon } from '../../ui/Icon';
import { Card, LargeHeader, Row, Screen, SectionTitle } from '../../ui/Layout';
import { Text } from '../../ui/Text';
import { space, useTheme } from '../../ui/theme';

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card style={{ flex: 1, padding: space(3.5) }}>
      <Text variant="caption" color="secondary">
        {label}
      </Text>
      <Text variant="title" tabular style={{ marginTop: space(1) }}>
        {value}
      </Text>
      {sub ? (
        <Text variant="caption" color="secondary" numberOfLines={1}>
          {sub}
        </Text>
      ) : null}
    </Card>
  );
}

export default function HistoryScreen() {
  const { c } = useTheme();
  // `now` is captured alongside the rows so stats stay pure during render.
  const [{ rows, now }, setData] = useState(() => ({ rows: listSessions(), now: Date.now() }));
  useEffect(() => onSessionsChanged(() => setData({ rows: listSessions(), now: Date.now() })), []);

  const stats = useMemo(() => {
    const weeks = weeklyMinutes(rows, now, 12);
    const thisWeek = weeks[weeks.length - 1]?.minutes ?? 0;
    const lastWeek = weeks[weeks.length - 2]?.minutes ?? 0;
    return {
      weeks,
      thisWeek,
      lastWeek,
      // Five whole calendar weeks ending this week.
      days: dailyMinutes(rows, now, 29 + ((new Date(now).getDay() + 6) % 7)),
      streak: streaks(rows, now),
      plans: planBreakdown(rows).slice(0, 5),
      totals: totals(rows),
      trend: resistanceTrend(rows, 20),
      months: groupByMonth(rows),
    };
  }, [rows, now]);

  if (rows.length === 0) {
    return (
      <Screen>
        <LargeHeader title="History" />
        <Card style={{ alignItems: 'center', paddingVertical: space(12) }}>
          <Icon name="chart" size={40} color={c.tertiary} />
          <Text variant="headline" style={{ marginTop: space(3) }}>
            No rides yet
          </Text>
          <Text variant="footnote" color="secondary" center style={{ marginTop: space(1), maxWidth: 260 }}>
            Finish a session and your stats, streaks and charts will show up here.
          </Text>
        </Card>
      </Screen>
    );
  }

  const delta = stats.thisWeek - stats.lastWeek;
  const fmtWeek = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

  return (
    <Screen>
      <LargeHeader title="History" />

      <View style={{ flexDirection: 'row', gap: space(3) }}>
        <Stat label="This week" value={`${stats.thisWeek} min`} sub={delta === 0 ? 'Same as last week' : `${delta > 0 ? '+' : ''}${delta} vs last week`} />
        <Stat label="Streak" value={`${stats.streak.current} ${stats.streak.current === 1 ? 'day' : 'days'}`} sub={`Best ${stats.streak.best}`} />
      </View>
      <View style={{ flexDirection: 'row', gap: space(3), marginTop: space(3) }}>
        <Stat label="Rides" value={String(stats.totals.sessions)} sub={`Longest ${stats.totals.longestMin} min`} />
        <Stat label="Total time" value={stats.totals.minutes < 60 ? `${stats.totals.minutes} min` : `${stats.totals.hours} h`} sub={stats.totals.avgEffort != null ? `Avg effort ${stats.totals.avgEffort}/5` : 'Rate rides to see effort'} />
      </View>

      <SectionTitle>Minutes per week</SectionTitle>
      <Card>
        <BarChart
          data={stats.weeks.map((w) => ({ label: `Week of ${fmtWeek(w.start)}`, tick: fmtWeek(w.start), value: w.minutes }))}
          format={(v) => `${v} min`}
          labelEvery={3}
        />
      </Card>

      <SectionTitle>Last 5 weeks</SectionTitle>
      <Card style={{ alignItems: 'center' }}>
        <ActivityGrid days={stats.days} />
      </Card>

      <SectionTitle>Average resistance</SectionTitle>
      <Card>
        <Sparkline values={stats.trend} />
        <Text variant="caption" color="secondary" style={{ marginTop: space(2) }}>
          Last {stats.trend.length} {stats.trend.length === 1 ? "ride" : "rides"} · higher means harder sessions
        </Text>
      </Card>

      <SectionTitle>Plans you ride most</SectionTitle>
      <Card>
        <HBarChart data={stats.plans.map((p) => ({ label: p.name, value: p.minutes, sub: `${p.count}×` }))} format={(v) => `${v} min`} />
      </Card>

      {stats.months.map((m) => (
        <View key={m.key}>
          <SectionTitle>{m.title}</SectionTitle>
          <Card padded={false}>
            {m.rows.map((r, i) => {
              const d = new Date(r.startedAt);
              return (
                <Row
                  key={r.id}
                  title={r.planName}
                  subtitle={`${d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })} · ${d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}${
                    r.completed ? '' : ' · ended early'
                  }`}
                  value={formatClock(r.activeSec)}
                  last={i === m.rows.length - 1}
                  left={
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.accent, opacity: r.effort ? 0.25 + r.effort * 0.15 : 0.15 }} />
                  }
                  onPress={() => router.push(`/summary/${r.id}`)}
                  onLongPress={() =>
                    Alert.alert('Delete this ride?', `${r.planName} · ${d.toLocaleDateString()}`, [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Delete', style: 'destructive', onPress: () => deleteSession(r.id) },
                    ])
                  }
                />
              );
            })}
          </Card>
        </View>
      ))}
      <Text variant="caption" color="tertiary" center style={{ marginTop: space(4) }}>
        Long-press a ride to delete it
      </Text>
    </Screen>
  );
}
