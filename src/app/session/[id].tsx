import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { longDate } from '../../dates';
import { getKv, setKv } from '../../db';
import type { EventOf } from '../../schema';
import { useCoach } from '../../state';
import { Bullets, Button, Choices, Input, OpenLink, Panel, Row, Screen, Section, T, TrackLabel } from '../../ui';

type Result = 'solved' | 'stuck' | 'skipped';
type Draft = {
  minutes: string;
  difficulty?: EventOf<'session'>['difficulty'];
  confidence?: number;
  note: string;
  answer: string;
  results: Record<string, Result>;
  /** Timer: seconds counted so far, and when it was last started. */
  seconds: number;
  startedAt?: number;
};
const EMPTY: Draft = { minutes: '', note: '', answer: '', results: {}, seconds: 0 };
const elapsed = (d: Draft) => d.seconds + (d.startedAt ? Math.max(0, (Date.now() - d.startedAt) / 1000) : 0);
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export default function SessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { planned, done, log } = useCoach();
  const item = planned.find((p) => p.session.id === id);
  const logged = done.get(id);
  const [d, setD] = useState<Draft>();
  const [, tick] = useState(0);
  const [saving, setSaving] = useState(false);
  const saved = useRef(false);

  useEffect(() => {
    getKv(`draft:${id}`).then((raw) => {
      if (raw) return setD({ ...EMPTY, ...JSON.parse(raw) });
      if (!logged) return setD(EMPTY);
      const { minutes, difficulty, confidence, note, answer, problems } = logged;
      setD({ ...EMPTY, minutes: String(minutes), difficulty, confidence, note, answer, results: Object.fromEntries(problems.map((p) => [p.url, p.result])) });
    });
    // The form is filled once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  useEffect(() => {
    if (!d?.startedAt) return;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [d?.startedAt]);

  if (!item) return <Screen><Panel><T>This session is no longer in your plan.</T></Panel></Screen>;
  if (!d) return <Screen>{null}</Screen>;
  const { session } = item;

  // Every change is kept as a draft, so leaving the screen loses nothing.
  const set = (change: Partial<Draft>) => {
    const next = { ...d, ...change };
    setD(next);
    if (!saved.current) setKv(`draft:${id}`, JSON.stringify(next)).catch(() => undefined);
  };
  const seconds = elapsed(d);
  const minutes = d.minutes !== '' ? Number(d.minutes) : Math.round(seconds / 60);
  const validMinutes = Number.isInteger(minutes) && minutes > 0 && minutes <= 1440;
  const missing = [!validMinutes && 'time spent', !d.difficulty && 'difficulty', !d.confidence && 'confidence'].filter(Boolean);

  const save = async () => {
    setSaving(true);
    saved.current = true;
    try {
      await log({
        kind: 'session', sessionId: session.id, track: session.track, topic: session.topic, title: session.title, minutes,
        difficulty: d.difficulty!, confidence: d.confidence!, note: d.note.trim(), answer: d.answer.trim(),
        problems: session.problems.map((p) => ({ ...p, result: d.results[p.url] ?? 'skipped' })),
      });
      await setKv(`draft:${id}`, null);
      router.back();
    } catch {
      saved.current = false;
      setSaving(false);
    }
  };

  return (
    <Screen>
      <View style={{ gap: 6 }}>
        <TrackLabel track={session.track} after={`${session.minutes} min · ${longDate(item.date)}`} />
        <T kind="title">{session.title}</T>
      </View>
      <Panel>
        <Row style={{ justifyContent: 'space-between' }}>
          <T kind="title" style={{ fontVariant: ['tabular-nums'] }}>{clock(seconds)}</T>
          {d.startedAt
            ? <Button title="Pause" kind="plain" icon="pause" onPress={() => set({ seconds, startedAt: undefined })} />
            : <Button title={d.seconds ? 'Resume' : 'Start timer'} icon="play" onPress={() => set({ startedAt: Date.now() })} />}
        </Row>
      </Panel>
      <Section title="Steps"><Panel><Bullets items={session.steps} /></Panel></Section>
      {session.problems.length > 0 && (
        <Section title="Problems">
          {session.problems.map((p) => (
            <Panel key={p.url}>
              <OpenLink link={p} />
              <Choices<Result> label={p.title} value={d.results[p.url]} onChange={(r) => set({ results: { ...d.results, [p.url]: r } })}
                options={[{ value: 'solved', label: 'Solved' }, { value: 'stuck', label: 'Stuck' }, { value: 'skipped', label: 'Skipped' }]} />
            </Panel>
          ))}
        </Section>
      )}
      {session.resources.length > 0 && <Section title="Resources"><Panel style={{ gap: 0 }}>{session.resources.map((r) => <OpenLink key={r.url} link={r} />)}</Panel></Section>}
      <Section title={logged ? 'Edit your log' : 'How did it go?'}>
        <Panel style={{ gap: 18 }}>
          <Input label="Minutes spent" keyboardType="number-pad" maxLength={4} value={d.minutes} placeholder={seconds >= 30 ? `${Math.round(seconds / 60)} from the timer` : String(session.minutes)} onChangeText={(t) => set({ minutes: t.replace(/\D/g, '') })} />
          <View style={{ gap: 8 }}><T bold>Difficulty</T>
            <Choices label="Difficulty" value={d.difficulty} onChange={(difficulty) => set({ difficulty })} options={[{ value: 'too-easy', label: 'Too easy' }, { value: 'right', label: 'About right' }, { value: 'too-hard', label: 'Too hard' }]} />
          </View>
          <View style={{ gap: 8 }}><T bold>Confidence</T><T kind="small" muted>1 is lost, 5 is ready to explain it to someone else.</T>
            <Choices label="Confidence" value={d.confidence} onChange={(confidence) => set({ confidence })} options={[1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }))} />
          </View>
          {session.question && <Input label={session.question} hint="Your coach marks this answer in the next update." multiline maxLength={4000} value={d.answer} onChangeText={(answer) => set({ answer })} />}
          <Input label="What broke, and how did you fix it?" hint="These notes are what you come back to later." multiline maxLength={4000} value={d.note} onChangeText={(note) => set({ note })} />
          {missing.length > 0 && <T kind="small" muted>{`Still needed: ${missing.join(', ')}.`}</T>}
          <Button title={logged ? 'Save changes' : 'Finish session'} disabled={missing.length > 0 || saving} onPress={save} />
        </Panel>
      </Section>
    </Screen>
  );
}
