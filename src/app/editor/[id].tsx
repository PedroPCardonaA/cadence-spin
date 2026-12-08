import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, TextInput, View, useWindowDimensions } from 'react-native';
import { getPlan, savePlan } from '../../db/plans';
import { formatClock, totalSeconds } from '../../lib/scale';
import { uid, type Plan, type Position, type Segment, type SegmentRole } from '../../lib/types';
import { IntensityStrip } from '../../ui/Charts';
import { Icon, type IconName } from '../../ui/Icon';
import { Button, Card, LargeHeader, Screen, SectionTitle, SegmentedControl, Stepper } from '../../ui/Layout';
import { Tap } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { fonts, space, useTheme } from '../../ui/theme';

const newSegment = (role: SegmentRole = 'main'): Segment => ({
  id: uid(),
  name: role === 'warmup' ? 'Warm-up' : role === 'cooldown' ? 'Cool-down' : 'Interval',
  seconds: role === 'main' ? 120 : 300,
  rpm: role === 'main' ? [85, 95] : [75, 85],
  resistance: role === 'main' ? 5 : 3,
  position: 'seated',
  role,
});

const ROLE_LABEL: Record<SegmentRole, string> = { warmup: 'Warm-up', main: 'Main', cooldown: 'Cool-down' };

function SmallButton({ icon, onPress, disabled, danger }: { icon: IconName; onPress: () => void; disabled?: boolean; danger?: boolean }) {
  const { c } = useTheme();
  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      haptic="select"
      style={{ width: 40, height: 36, borderRadius: 10, backgroundColor: c.fill, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.3 : 1 }}
    >
      <Icon name={icon} size={18} color={danger ? c.danger : c.text} />
    </Tap>
  );
}

export default function EditorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const [existing] = useState(() => (id !== 'new' ? getPlan(id) : null));

  const [name, setName] = useState(existing?.name ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [segments, setSegments] = useState<Segment[]>(existing?.segments ?? [newSegment('warmup'), newSegment('main'), newSegment('cooldown')]);
  const [open, setOpen] = useState<string | null>(null);

  const patch = (sid: string, p: Partial<Segment>) => setSegments((all) => all.map((s) => (s.id === sid ? { ...s, ...p } : s)));
  const move = (i: number, d: number) =>
    setSegments((all) => {
      const next = [...all];
      const [x] = next.splice(i, 1);
      next.splice(i + d, 0, x);
      return next;
    });

  const save = () => {
    if (!name.trim()) return Alert.alert('Name your plan', 'Give the plan a short name, e.g. “Tabata Tuesday”.');
    if (!segments.some((s) => s.role === 'main')) return Alert.alert('Add a main segment', 'A plan needs at least one main segment to repeat and scale.');
    const plan: Plan = { id: existing?.id ?? uid(), name: name.trim(), description: description.trim(), segments, isPreset: false };
    savePlan(plan);
    router.back();
  };

  const inputStyle = { fontFamily: fonts.regular, fontSize: 17, color: c.text, paddingVertical: space(3) } as const;

  return (
    <Screen keyboardShouldPersistTaps="handled">
      <LargeHeader
        title={existing ? 'Edit plan' : 'New plan'}
        back="Cancel"
        right={
          <Tap onPress={save} hitSlop={10}>
            <Text color="accent" weight="semibold">
              Save
            </Text>
          </Tap>
        }
      />

      <Card padded={false} style={{ paddingHorizontal: space(4) }}>
        <TextInput value={name} onChangeText={setName} placeholder="Plan name" placeholderTextColor={c.tertiary} style={[inputStyle, { borderBottomWidth: 0.5, borderBottomColor: c.separator }]} />
        <TextInput value={description} onChangeText={setDescription} placeholder="Description (optional)" placeholderTextColor={c.tertiary} style={inputStyle} />
      </Card>

      <Card style={{ marginTop: space(4) }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: space(3) }}>
          <Text variant="footnote" color="secondary">
            Base length
          </Text>
          <Text variant="footnote" color="secondary" tabular>
            {formatClock(totalSeconds(segments))}
          </Text>
        </View>
        <IntensityStrip segments={segments} width={width - space(16)} height={44} />
        <Text variant="caption" color="tertiary" style={{ marginTop: space(3) }}>
          When you pick a session length, main segments repeat and stretch to fit. Warm-up and cool-down stay about the same.
        </Text>
      </Card>

      <SectionTitle>Segments</SectionTitle>
      {segments.map((s, i) => {
        const isOpen = open === s.id;
        return (
          <Card key={s.id} style={{ marginBottom: space(2.5) }} padded={false}>
            <Tap onPress={() => setOpen(isOpen ? null : s.id)} haptic="select" style={{ flexDirection: 'row', alignItems: 'center', padding: space(4) }}>
              <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: c.accent, opacity: 0.25 + s.resistance * 0.075, marginRight: space(3) }} />
              <View style={{ flex: 1 }}>
                <Text variant="headline">{s.name || 'Untitled'}</Text>
                <Text variant="footnote" color="secondary">
                  {ROLE_LABEL[s.role]} · {s.rpm[0]}–{s.rpm[1]} RPM · R{s.resistance} · {s.position === 'standing' ? 'Standing' : 'Seated'}
                </Text>
              </View>
              <Text tabular color="secondary" style={{ marginRight: space(2) }}>
                {formatClock(s.seconds)}
              </Text>
              <View style={{ transform: [{ rotate: isOpen ? '90deg' : '0deg' }] }}>
                <Icon name="chevron" size={18} color={c.tertiary} />
              </View>
            </Tap>

            {isOpen ? (
              <View style={{ paddingHorizontal: space(4), paddingBottom: space(4), borderTopWidth: 0.5, borderTopColor: c.separator }}>
                <TextInput value={s.name} onChangeText={(t) => patch(s.id, { name: t })} placeholder="Segment name" placeholderTextColor={c.tertiary} style={inputStyle} />
                <SegmentedControl<SegmentRole> options={['warmup', 'main', 'cooldown']} value={s.role} format={(r) => ROLE_LABEL[r]} onChange={(role) => patch(s.id, { role })} />
                <View style={{ height: space(2) }} />
                <Stepper label="Duration" value={s.seconds} step={15} min={15} max={3600} format={formatClock} onChange={(v) => patch(s.id, { seconds: v })} />
                <Stepper label="Cadence from" value={s.rpm[0]} step={5} min={40} max={s.rpm[1]} format={(v) => `${v} rpm`} onChange={(v) => patch(s.id, { rpm: [v, s.rpm[1]] })} />
                <Stepper label="Cadence to" value={s.rpm[1]} step={5} min={s.rpm[0]} max={140} format={(v) => `${v} rpm`} onChange={(v) => patch(s.id, { rpm: [s.rpm[0], v] })} />
                <Stepper label="Resistance" value={s.resistance} step={1} min={1} max={10} format={(v) => `${v} / 10`} onChange={(v) => patch(s.id, { resistance: v })} />
                <View style={{ height: space(2) }} />
                <SegmentedControl<Position> options={['seated', 'standing']} value={s.position} format={(p) => (p === 'seated' ? 'Seated' : 'Standing')} onChange={(position) => patch(s.id, { position })} />
                <View style={{ flexDirection: 'row', gap: space(2), marginTop: space(4) }}>
                  <SmallButton icon="up" disabled={i === 0} onPress={() => move(i, -1)} />
                  <SmallButton icon="down" disabled={i === segments.length - 1} onPress={() => move(i, 1)} />
                  <SmallButton
                    icon="copy"
                    onPress={() =>
                      setSegments((all) => {
                        const next = [...all];
                        next.splice(i + 1, 0, { ...s, id: uid() });
                        return next;
                      })
                    }
                  />
                  <View style={{ flex: 1 }} />
                  <SmallButton icon="trash" danger disabled={segments.length <= 1} onPress={() => setSegments((all) => all.filter((x) => x.id !== s.id))} />
                </View>
              </View>
            ) : null}
          </Card>
        );
      })}

      <Button
        title="Add segment"
        kind="secondary"
        icon={<Icon name="plus" size={20} color={c.accent} />}
        onPress={() => {
          const seg = newSegment('main');
          // Insert before trailing cool-down segments.
          setSegments((all) => {
            let at = all.length;
            while (at > 0 && all[at - 1].role === 'cooldown') at--;
            const next = [...all];
            next.splice(at, 0, seg);
            return next;
          });
          setOpen(seg.id);
        }}
        style={{ marginTop: space(2) }}
      />
    </Screen>
  );
}
