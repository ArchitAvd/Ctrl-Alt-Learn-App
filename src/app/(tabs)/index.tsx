import { router } from 'expo-router';
import { View } from 'react-native';
import { addDays, longDate, shortDate, weekStart } from '../../dates';
import { checkedItems, dueCards, hoursByWeek, phaseOn, redoQueue, streak } from '../../feedback';
import { useCoach } from '../../state';
import { Button, Check, Panel, Row, Screen, Section, T } from '../../ui';
import { ReviewCard, SessionRow } from '../../ui/coach';

export default function Today() {
  const { today, content, events, planned, done, log } = useCoach();
  const { plan } = content;
  const mine = planned.filter((p) => p.date === today);
  const missed = planned.filter((p) => p.date < today && p.date >= addDays(today, -7) && !done.has(p.session.id));
  const next = planned.find((p) => p.date > today && !done.has(p.session.id));
  const cards = dueCards(content.cards, events, today).length;
  const redo = redoQueue(events).filter((r) => r.due <= today).length;
  const review = content.reviews.filter((r) => r.date <= today).sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  const checks = checkedItems(events);
  const checkIn = plan.checkIns.find((c) => addDays(c.date, -2) <= today && today <= addDays(c.date, 7));
  const phase = phaseOn(content, today);
  const days = streak(planned, events, today);
  const hours = hoursByWeek(events, today, 1)[0].hours;
  const started = today >= weekStart(plan.start);

  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <T kind="title">{longDate(today)}</T>
        <T muted>{started ? `${days === 1 ? '1 study day' : `${days} study days`} in a row · ${hours} of ${plan.weeklyHours} hours this week` : `Your plan starts on ${longDate(plan.start)}.`}</T>
      </View>

      {mine.map((p) => <SessionRow key={p.session.id} planned={p} />)}
      {mine.length === 0 && (
        <Panel>
          <T bold>{started ? 'Nothing planned today' : 'First session'}</T>
          {next ? <T muted>{`Next: ${next.session.title}, ${longDate(next.date)}`}</T> : <T muted>{`No sessions are written for the days ahead yet. Current focus: ${phase.exercise}.`}</T>}
          {next && <Button kind="plain" title={started ? 'Do it today' : 'See the session'} onPress={() => router.push(`/session/${next.session.id}`)} />}
        </Panel>
      )}

      {(cards > 0 || redo > 0) && (
        <Panel>
          <T bold>{[cards && `${cards} quiz ${cards === 1 ? 'card' : 'cards'}`, redo && `${redo} ${redo === 1 ? 'problem' : 'problems'} to redo`].filter(Boolean).join(' and ')}</T>
          <Button title="Start review" onPress={() => router.navigate('/review')} />
        </Panel>
      )}

      {checkIn && (
        <Section title={checkIn.title}>
          <Panel>
            {checkIn.items.map((i) => {
              const on = checks.get(`${checkIn.id}/${i.id}`) ?? false;
              return <Check key={i.id} label={i.text} done={on} onPress={() => log({ kind: 'check', checkInId: checkIn.id, itemId: i.id, done: !on })} />;
            })}
          </Panel>
        </Section>
      )}

      {missed.length > 0 && (
        <Section title="Not done yet">
          {missed.map((p) => (
            <View key={p.session.id} style={{ gap: 8 }}>
              <SessionRow planned={p} note={`planned for ${shortDate(p.date)}`} />
              <Row><Button kind="plain" title="Move to today" onPress={() => log({ kind: 'move', sessionId: p.session.id, to: today })} style={{ flex: 1 }} /></Row>
            </View>
          ))}
        </Section>
      )}

      {review && <Section title="From your coach"><ReviewCard review={review} /></Section>}
    </Screen>
  );
}
