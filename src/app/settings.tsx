import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { DAY_LONG, DAY_SHORT } from '../dates';
import { store } from '../db';
import { usualDays } from '../feedback';
import { askPermission } from '../notifications';
import { useCoach } from '../state';
import { Button, Check, Panel, Row, Screen, Section, T, useTheme } from '../ui';
import { ConnectPanel, ImportPanel } from '../ui/setup';

const shiftTime = (t: string, by: number) => {
  const [h, m] = t.split(':').map(Number);
  const n = (h * 60 + m + by + 1440) % 1440;
  return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
};

export default function SettingsScreen() {
  const c = useTheme();
  const { settings, update, connected, content, events, log } = useCoach();
  const [message, setMessage] = useState('');
  const days = usualDays(content.plan, events);

  const reminders = async () => {
    if (!settings.reminders && !(await askPermission())) {
      setMessage('Notifications are blocked for this app. Allow them in Android settings.');
      return Linking.openSettings();
    }
    await update({ reminders: !settings.reminders });
  };
  const exportAll = async () => {
    const file = new File(Paths.cache, 'learning-coach-export.json');
    if (file.exists) file.delete();
    file.create();
    // The plan is written in the same form that "Import a plan file" reads.
    const files = Object.fromEntries((await store.content()).map((f) => [f.path, JSON.parse(f.json)]));
    file.write(JSON.stringify({ exportedAt: new Date().toISOString(), content: files, events }, null, 2));
    await Sharing.shareAsync(file.uri, { mimeType: 'application/json' });
  };
  const time = (label: string, key: 'weekdayTime' | 'weekendTime') => (
    <Row style={{ justifyContent: 'space-between' }}>
      <T style={{ flex: 1 }}>{label}</T>
      <Button kind="plain" title="−" onPress={() => update({ [key]: shiftTime(settings[key], -30) })} />
      <T bold style={{ fontVariant: ['tabular-nums'] }}>{settings[key]}</T>
      <Button kind="plain" title="+" onPress={() => update({ [key]: shiftTime(settings[key], 30) })} />
    </Row>
  );

  return (
    <Screen>
      <Section title="Sync with your coach"><ConnectPanel /></Section>
      {!connected && <Section title="Import a plan file"><ImportPanel /></Section>}
      <Section title="Reminders">
        <Panel>
          <Check label="Remind me on study days" done={settings.reminders} onPress={reminders} />
          {!!message && <T color={c.bad}>{message}</T>}
          {settings.reminders && <>{time('Weekdays', 'weekdayTime')}{time('Weekends', 'weekendTime')}</>}
        </Panel>
      </Section>
      <Section title="Usual study days">
        <Panel>
          <T kind="small" muted>Your coach uses these when it writes new weeks. To move a session already planned, use the Week tab.</T>
          {content.plan.tracks.map(({ id, name }) => (
            <View key={id} style={{ gap: 8 }}>
              <T bold>{`${name}: ${days[id].map((d) => DAY_LONG[d]).join(', ') || 'none'}`}</T>
              <DayToggles label={name} days={days[id]} onChange={(next) => log({ kind: 'usual-days', days: { ...days, [id]: next } })} />
            </View>
          ))}
        </Panel>
      </Section>
      <Section title="Your data">
        <Panel><T>Export everything the app knows as one JSON file. The access token is not included.</T><Button kind="plain" title="Export" onPress={exportAll} /></Panel>
      </Section>
    </Screen>
  );
}

function DayToggles({ label, days, onChange }: { label: string; days: number[]; onChange(d: number[]): void }) {
  const c = useTheme();
  return (
    <Row style={{ flexWrap: 'wrap', gap: 6 }}>
      {[1, 2, 3, 4, 5, 6, 0].map((d) => {
        const on = days.includes(d);
        return (
          <Pressable key={d} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${label} on ${DAY_LONG[d]}`}
            onPress={() => onChange(on ? days.filter((x) => x !== d) : [...days, d])}
            style={{ minHeight: 44, minWidth: 44, paddingHorizontal: 6, borderRadius: 10, borderWidth: 1, borderColor: on ? c.accent : c.line, backgroundColor: on ? c.soft : c.surface, alignItems: 'center', justifyContent: 'center' }}>
            <T kind="small" bold={on} color={on ? c.accent : undefined}>{DAY_SHORT[d]}</T>
          </Pressable>
        );
      })}
    </Row>
  );
}
