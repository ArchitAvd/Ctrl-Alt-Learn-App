import { useState } from 'react';
import { View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { addDays, DAY_SHORT, dayOfMonth, longDate, MONTHS, shortDate, weekStart } from '../../dates';
import { useCoach } from '../../state';
import { Dot, OpenLink, Pager, Panel, Row, Screen, Section, T, useTheme, useTrackName } from '../../ui';
import { ReviewCard } from '../../ui/coach';

export default function Month() {
  const c = useTheme();
  const trackName = useTrackName();
  const { today, content, planned, done } = useCoach();
  const [month, setMonth] = useState(() => (today < content.plan.start ? content.plan.start : today).slice(0, 7));
  const shift = (n: number) => {
    const [y, m] = month.split('-').map(Number);
    const i = y * 12 + m - 1 + n;
    setMonth(`${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`);
  };
  const first = weekStart(`${month}-01`);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(first, i));
  const weeks = [0, 1, 2, 3, 4, 5].map((w) => cells.slice(w * 7, w * 7 + 7)).filter((w) => w.some((d) => d.startsWith(month)));
  const phases = content.plan.phases.filter((p) => p.start.slice(0, 7) <= month && p.end.slice(0, 7) >= month);
  const reviews = content.reviews.filter((r) => r.kind === 'monthly' && r.date.startsWith(month));

  return (
    <Screen>
      <Pager title={`${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`} onPrev={() => shift(-1)} onNext={() => shift(1)} />
      <Panel>
        <Row style={{ gap: 0 }}>{[1, 2, 3, 4, 5, 6, 0].map((d) => <T key={d} kind="small" muted style={{ flex: 1, textAlign: 'center' }}>{DAY_SHORT[d]}</T>)}</Row>
        {weeks.map((w) => (
          <Row key={w[0]} style={{ gap: 0, alignItems: 'flex-start' }}>
            {w.map((d) => {
              const mine = d.startsWith(month) ? planned.filter((p) => p.date === d) : [];
              const label = `${longDate(d)}: ${mine.length ? mine.map((p) => `${trackName(p.session.track)}${done.has(p.session.id) ? ', done' : ''}`).join('; ') : 'nothing planned'}`;
              return (
                <View key={d} accessible accessibilityLabel={label} style={{ flex: 1, alignItems: 'center', gap: 4, minHeight: 46 }}>
                  {d.startsWith(month) && (
                    <>
                      <View style={{ width: 30, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: d === today ? c.accent : 'transparent' }}>
                        <T kind="small" color={d === today ? c.onAccent : undefined}>{dayOfMonth(d)}</T>
                      </View>
                      <Row style={{ gap: 3 }}>
                        {mine.map((p) => (done.has(p.session.id) ? <Ionicons key={p.session.id} name="checkmark-circle" size={13} color={c.good} /> : <Dot key={p.session.id} track={p.session.track} size={8} />))}
                      </Row>
                    </>
                  )}
                </View>
              );
            })}
          </Row>
        ))}
        <Row style={{ flexWrap: 'wrap', rowGap: 4 }}>
          {content.plan.tracks.map((t) => <Row key={t.id} style={{ gap: 6 }}><Dot track={t.id} size={8} /><T kind="small" muted>{t.name}</T></Row>)}
          <Row style={{ gap: 6 }}><Ionicons name="checkmark-circle" size={13} color={c.good} /><T kind="small" muted>Done</T></Row>
        </Row>
      </Panel>
      {reviews.map((r) => <ReviewCard key={r.id} review={r} />)}
      {phases.map((p) => (
        <Section key={p.id} title={p.title}>
          <Panel>
            <T kind="small" muted>{`Weeks ${p.weeks} · ${shortDate(p.start)} – ${shortDate(p.end)}`}</T>
            <View><T kind="small" muted>Exercise</T><T>{p.exercise}</T></View>
            {content.plan.tracks.filter((t) => p.focus[t.id]).map((t) => (
              <View key={t.id}><T kind="small" muted>{t.name}</T><T>{p.focus[t.id]}</T></View>
            ))}
          </Panel>
        </Section>
      ))}
      {phases.length === 0 && <Panel><T>This month is outside your plan.</T></Panel>}
      <Section title="Resources"><Panel style={{ gap: 0 }}>{content.plan.resources.map((r) => <OpenLink key={r.url} link={r} />)}</Panel></Section>
    </Screen>
  );
}
